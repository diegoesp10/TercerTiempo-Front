<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { api } from '@/api';
import { ApiError, errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import FitBox from '@/components/ui/FitBox.vue';
import Modal from '@/components/ui/Modal.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import Spinner from '@/components/ui/Spinner.vue';
import StatCard from '@/components/ui/StatCard.vue';
import { centsToEuros, eurosToCents } from '@/components/passes/passes';
import { confirmDialog } from '@/composables/useConfirm';
import { useAsync } from '@/composables/useAsync';
import { useSort } from '@/composables/useSort';
import { useAuthStore } from '@/stores/auth';
import type { ClubAttendanceDto, MatchAttendanceDto, TicketSaleDto } from '@/types/attendance';
import { formatKickoff, formatMoney } from '@/utils/format';

const MAX_TICKET_TYPES = 10;
const MAX_COUNT = 100_000;

const auth = useAuthStore();
// Sin la licencia del club vigente la taquilla no se ve (lo apuntado se conserva): en vez del error, el camino a renovarla.
const LICENSE_REQUIRED = 'attendance.license_required';
const needsLicense = ref(false);
const { data, loading, error } = useAsync(async () => {
  needsLicense.value = false;
  try {
    return await api.attendance.get();
  } catch (e) {
    needsLicense.value = e instanceof ApiError && e.code === LICENSE_REQUIRED;
    throw e;
  }
}, { immediate: auth.isClub, redirectOnError: false });
const attendance = computed<ClubAttendanceDto | null>(() => data.value);
const money = (cents: number) => formatMoney(cents, attendance.value?.currency ?? 'EUR');
const number = (value: number) => value.toLocaleString('es-ES');

// --- Filtros: equipo y si se cuentan también los partidos de fuera (la taquilla suele ser la de casa) ---
type Where = 'home' | 'all';
const teamId = ref<string>('');
const where = ref<Where>('home');
const whereOptions = [
  { value: 'home', label: 'En casa', title: 'Los partidos en los que el equipo juega en casa: los de vuestra taquilla' },
  { value: 'all', label: 'Todos', title: 'También los de fuera (por si apuntáis lo que vendisteis de la entrada del rival)' },
] as const;

const teams = computed(() => attendance.value?.teams ?? []);
const selectedTeam = computed(() => teams.value.find((t) => t.teamId === teamId.value) ?? null);
const inFilter = computed(() =>
  (attendance.value?.matches ?? []).filter((m) => (!teamId.value || m.teamId === teamId.value) && (where.value === 'all' || m.isHome)),
);
// Se apuntan los que ya han empezado; de los que faltan, solo cuántos.
const rows = computed(() => inFilter.value.filter((m) => m.started));
const upcoming = computed(() => inFilter.value.length - rows.value.length);
const recorded = computed(() => rows.value.filter((m) => m.recorded));
const pendingHome = computed(() => rows.value.filter((m) => m.isHome && !m.recorded).length);
const filterSummary = computed(() =>
  [
    `Temporada ${attendance.value?.seasonLabel ?? 'actual'}.`,
    pendingHome.value ? `${pendingHome.value} ${pendingHome.value === 1 ? 'partido en casa jugado está' : 'partidos en casa jugados están'} sin apuntar.` : '',
    upcoming.value ? `${upcoming.value} ${upcoming.value === 1 ? 'partido está' : 'partidos están'} por jugar: se apuntan cuando empiecen.` : '',
  ]
    .filter(Boolean)
    .join(' '),
);

const totals = computed(() => {
  const withCount = recorded.value.filter((m) => m.spectators !== null);
  const spectators = withCount.reduce((sum, m) => sum + (m.spectators ?? 0), 0);
  const tickets = recorded.value.reduce((sum, m) => sum + m.ticketsSold, 0);
  const revenue = recorded.value.reduce((sum, m) => sum + m.revenueCents, 0);
  return {
    matches: recorded.value.length,
    spectators,
    averageSpectators: withCount.length ? Math.round(spectators / withCount.length) : null,
    tickets,
    revenue,
    averageRevenue: recorded.value.length ? Math.round(revenue / recorded.value.length) : null,
  };
});

type SortKey = 'match' | 'spectators' | 'tickets' | 'revenue';
const { sorted, sortBy, state } = useSort<MatchAttendanceDto, SortKey>(
  rows,
  {
    match: (m) => Date.parse(m.match.kickoffAt),
    spectators: (m) => m.spectators,
    tickets: (m) => (m.recorded ? m.ticketsSold : null),
    revenue: (m) => (m.recorded ? m.revenueCents : null),
  },
  'match',
);

const fixture = (m: MatchAttendanceDto) => `${m.match.homeTeam.name} - ${m.match.awayTeam.name}`;
const result = (m: MatchAttendanceDto) =>
  m.match.homeGoals !== null && m.match.awayGoals !== null ? `${m.match.homeGoals} - ${m.match.awayGoals}` : null;
const rowKey = (m: MatchAttendanceDto) => `${m.teamId}:${m.matchId}`;

function replaceRow(updated: MatchAttendanceDto) {
  const current = attendance.value;
  if (!current) return;
  const matches = current.matches.map((m) => (m.teamId === updated.teamId && m.matchId === updated.matchId ? updated : m));
  // Lo último apuntado es lo que se propone en el siguiente partido.
  const lastTickets = updated.recorded && updated.tickets.length ? updated.tickets : current.lastTickets;
  data.value = { ...current, matches, lastTickets };
}

// --- Apuntar o corregir la taquilla de un partido ---
interface TicketLine { key: number; name: string; price: string; sold: string }
let nextKey = 0;
const editing = ref<MatchAttendanceDto | null>(null);
const form = reactive({ spectators: '', notes: '', lines: [] as TicketLine[] });
const formError = ref<string | null>(null);
const busy = ref(false);
const notice = ref<string | null>(null);

const lineFrom = (t: Pick<TicketSaleDto, 'name' | 'priceCents'>, sold: number | null): TicketLine => ({
  key: nextKey++,
  name: t.name,
  price: centsToEuros(t.priceCents),
  sold: sold === null ? '' : String(sold),
});

function open(m: MatchAttendanceDto) {
  editing.value = m;
  formError.value = null;
  notice.value = null;
  form.spectators = m.spectators === null ? '' : String(m.spectators);
  form.notes = m.notes ?? '';
  // Sin apuntar: los tipos y precios de la última taquilla, con las vendidas por rellenar.
  const proposal = m.recorded ? m.tickets.map((t) => lineFrom(t, t.sold)) : (attendance.value?.lastTickets ?? []).map((t) => lineFrom(t, null));
  form.lines = proposal.length || m.recorded ? proposal : [lineFrom({ name: 'General', priceCents: 0 }, null)];
  if (!m.recorded && proposal.length === 0) form.lines[0].price = '';
}

function addLine() {
  if (form.lines.length < MAX_TICKET_TYPES) form.lines.push({ key: nextKey++, name: '', price: '', sold: '' });
}

const parseCount = (text: string): number | null | undefined => {
  const value = text.trim().replace(/\./g, '');
  if (value === '') return null;
  if (!/^\d{1,6}$/.test(value)) return undefined;
  const count = Number(value);
  return count <= MAX_COUNT ? count : undefined;
};

const lineCents = (line: TicketLine) => eurosToCents(line.price);
const lineAmount = (line: TicketLine) => {
  const cents = lineCents(line);
  const sold = parseCount(line.sold);
  return cents === null || sold === undefined ? null : cents * (sold ?? 0);
};
const formTotals = computed(() => ({
  tickets: form.lines.reduce((sum, l) => sum + (parseCount(l.sold) ?? 0), 0),
  revenue: form.lines.reduce((sum, l) => sum + (lineAmount(l) ?? 0), 0),
}));
const spectatorsInvalid = computed(() => parseCount(form.spectators) === undefined);
const lineInvalid = (line: TicketLine) => ({
  name: line.name.trim().length > 60 || (!line.name.trim() && (line.price.trim() !== '' || line.sold.trim() !== '')),
  price: lineCents(line) === null,
  sold: parseCount(line.sold) === undefined,
});

async function save() {
  const m = editing.value;
  if (!m) return;
  const spectators = parseCount(form.spectators);
  if (spectators === undefined) return void (formError.value = `Los asistentes son un número entero, de 0 a ${number(MAX_COUNT)}.`);
  // Una línea sin nombre ni nada escrito no cuenta; con algo escrito y sin nombre, se pide el nombre.
  const lines = form.lines.filter((l) => l.name.trim() || l.price.trim() || l.sold.trim());
  const tickets = [];
  for (const line of lines) {
    const invalid = lineInvalid(line);
    if (!line.name.trim() || invalid.name) return void (formError.value = 'Cada tipo de entrada necesita un nombre (60 letras como mucho).');
    if (invalid.price) return void (formError.value = `El precio de «${line.name.trim()}» no es válido: en euros, con hasta dos decimales y 1.000 € como mucho.`);
    if (invalid.sold) return void (formError.value = `Las vendidas de «${line.name.trim()}» son un número entero, de 0 a ${number(MAX_COUNT)}.`);
    tickets.push({ name: line.name.trim(), priceCents: lineCents(line) ?? 0, sold: parseCount(line.sold) ?? 0 });
  }
  const names = tickets.map((t) => t.name.toLocaleLowerCase('es'));
  if (new Set(names).size !== names.length) return void (formError.value = 'Hay dos tipos de entrada con el mismo nombre: júntalos en una línea o cámbiale el nombre a uno.');

  busy.value = true;
  formError.value = null;
  try {
    const updated = await api.attendance.record(m.matchId, { teamId: m.teamId, spectators, tickets, notes: form.notes.trim() || null });
    replaceRow(updated);
    editing.value = null;
    notice.value = `Taquilla de ${fixture(updated)} guardada.`;
  } catch (e) {
    formError.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}

async function remove() {
  const m = editing.value;
  if (!m?.recorded) return;
  const ok = await confirmDialog({
    title: 'Borrar la taquilla',
    message: `Se borran los asistentes, las entradas y las notas de ${fixture(m)}. No se puede deshacer.`,
    confirmLabel: 'Borrar',
    danger: true,
  });
  if (!ok) return;
  busy.value = true;
  try {
    replaceRow(await api.attendance.remove(m.matchId, m.teamId));
    editing.value = null;
    notice.value = `Taquilla de ${fixture(m)} borrada.`;
  } catch (e) {
    formError.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}

// --- Exportar: el CSV lo arma la API con los mismos filtros, para abrirlo en Excel o en una hoja de cálculo ---
const exporting = ref(false);
const exportError = ref<string | null>(null);
async function exportCsv() {
  exporting.value = true;
  exportError.value = null;
  try {
    const blob = await api.attendance.export(teamId.value || null, where.value === 'home');
    const season = (attendance.value?.seasonLabel ?? 'temporada').replace(/\//g, '-');
    const url = URL.createObjectURL(new Blob([blob], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `Taquilla ${selectedTeam.value?.teamName ?? 'del club'} ${season}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    exportError.value = errorMessage(e);
  } finally {
    exporting.value = false;
  }
}
</script>

<template>
  <div>
    <PageHeader
      title="Taquilla"
      subtitle="Cuánta gente viene a los partidos de vuestros equipos, qué entradas vendéis y a qué precio. Solo la ve la cuenta del club: ni el cuerpo técnico ni los jugadores."
    >
      <template v-if="auth.isClub && attendance" #actions>
        <button type="button" class="btn-secondary" v-busy="exporting" :disabled="exporting || recorded.length === 0" :title="recorded.length === 0 ? 'Todavía no hay taquilla apuntada con estos filtros' : 'Descarga la taquilla con estos filtros para abrirla en una hoja de cálculo'" @click="exportCsv">
          <Icon icon="download" class="mr-1.5 h-3.5 w-3.5" />Exportar (CSV)
        </button>
      </template>
    </PageHeader>

    <Alert v-if="!auth.isClub" kind="warning">Solo la cuenta del club lleva la taquilla de sus partidos.</Alert>

    <template v-else>
      <Alert v-if="needsLicense" kind="warning" class="mb-4">
        {{ error }}
        <RouterLink :to="{ name: 'licenses' }" class="mt-2 block font-medium underline">Renovar la licencia del club</RouterLink>
      </Alert>
      <Alert v-else-if="error" kind="error" class="mb-4">{{ error }}</Alert>
      <Alert v-if="exportError" kind="error" class="mb-4">{{ exportError }}</Alert>
      <Alert v-if="notice" kind="success" class="mb-4">{{ notice }}</Alert>
      <Spinner v-if="loading && !attendance" />

      <template v-else-if="attendance">
        <!-- Filtros -->
        <section class="card mb-4 flex flex-wrap items-end gap-x-6 gap-y-3">
          <label v-if="teams.length > 1" class="min-w-0 flex-1 basis-56">
            <span class="label">Equipo</span>
            <select v-model="teamId" class="input w-full">
              <option value="">Todos los equipos del club</option>
              <option v-for="t in teams" :key="t.teamId" :value="t.teamId">{{ t.teamName }}</option>
            </select>
          </label>
          <div class="min-w-0">
            <span class="label">Partidos</span>
            <ChoiceToggle v-model="where" :options="whereOptions" label="Qué partidos contar" />
          </div>
          <p class="min-w-0 basis-full text-xs text-slate-500">{{ filterSummary }}</p>
        </section>

        <!-- Totales de la temporada con los filtros -->
        <div class="@container mb-6">
          <div class="grid grid-cols-1 gap-3 @sm:grid-cols-2 @4xl:grid-cols-4">
            <StatCard label="Partidos apuntados" :value="number(totals.matches)" :hint="rows.length ? `de ${number(rows.length)} ya jugados` : 'Ninguno jugado todavía'" accent />
            <StatCard label="Asistentes" :value="number(totals.spectators)" :hint="totals.averageSpectators !== null ? `${number(totals.averageSpectators)} de media por partido` : undefined" />
            <StatCard label="Entradas vendidas" :value="number(totals.tickets)" />
            <StatCard label="Recaudación" :value="money(totals.revenue)" :hint="totals.averageRevenue !== null ? `${money(totals.averageRevenue)} de media por partido` : undefined" />
          </div>
        </div>

        <section class="card">
          <h2 class="font-semibold text-slate-900">Partidos</h2>
          <p class="mt-1 text-xs text-slate-500">
            Pulsa «Apuntar» en cada partido jugado: los asistentes (con o sin entrada) y cada tipo de entrada con su precio
            y las vendidas. Te proponemos los tipos y precios del último partido apuntado.
          </p>

          <p v-if="rows.length === 0" class="mt-4 text-sm text-slate-500">
            {{ inFilter.length ? 'Ningún partido con estos filtros ha empezado todavía.' : 'No hay partidos de vuestros equipos con estos filtros en esta temporada.' }}
          </p>

          <!-- En ancho, tabla; si no cabe, cada partido es un bloque con sus cifras debajo. -->
          <FitBox v-else :steps="[[], ['stacked']]" class="group/att mt-3 overflow-x-hidden data-[stacked]:overflow-x-auto">
            <table class="min-w-full text-sm group-data-[stacked]/att:block">
              <thead class="text-xs uppercase tracking-wide text-slate-500 group-data-[stacked]/att:hidden">
                <tr>
                  <SortHeader class="py-2 pr-3 text-left" label="Partido" title="Fecha del partido" v-bind="state('match')" @sort="sortBy('match')" />
                  <SortHeader class="px-2 py-2 text-right" label="Asistentes" v-bind="state('spectators')" @sort="sortBy('spectators')" />
                  <SortHeader class="px-2 py-2 text-right" label="Entradas" title="Entradas vendidas" v-bind="state('tickets')" @sort="sortBy('tickets')" />
                  <SortHeader class="px-2 py-2 text-right" label="Recaudación" v-bind="state('revenue')" @sort="sortBy('revenue')" />
                  <th class="py-2 pl-2" />
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 group-data-[stacked]/att:block">
                <tr v-for="m in sorted" :key="rowKey(m)" class="group-data-[stacked]/att:flex group-data-[stacked]/att:flex-wrap group-data-[stacked]/att:items-center group-data-[stacked]/att:gap-x-4 group-data-[stacked]/att:gap-y-1 group-data-[stacked]/att:py-3">
                  <td class="py-2 pr-3 group-data-[stacked]/att:basis-full group-data-[stacked]/att:p-0">
                    <p class="break-words text-slate-900">{{ fixture(m) }}<span v-if="result(m)" class="ml-1.5 font-figures font-semibold tabular-nums text-slate-600">{{ result(m) }}</span></p>
                    <p class="text-xs text-slate-500">
                      {{ formatKickoff(m.match.kickoffAt) }}<template v-if="teams.length > 1"> · {{ m.teamName }}</template>
                      <Badge :tone="m.isHome ? 'blue' : 'slate'" class="ml-1">{{ m.isHome ? 'En casa' : 'Fuera' }}</Badge>
                      <Badge v-if="!m.recorded && m.isHome" tone="amber" class="ml-1">Sin apuntar</Badge>
                    </p>
                    <p v-if="m.notes" class="mt-0.5 break-words text-xs text-slate-500">«{{ m.notes }}»</p>
                  </td>
                  <td class="px-2 py-2 text-right tabular-nums group-data-[stacked]/att:p-0 group-data-[stacked]/att:text-left">
                    <span class="hidden text-xs text-slate-500 group-data-[stacked]/att:inline">Asistentes: </span>{{ m.spectators !== null ? number(m.spectators) : '—' }}
                  </td>
                  <td class="px-2 py-2 text-right tabular-nums group-data-[stacked]/att:p-0 group-data-[stacked]/att:text-left">
                    <span class="hidden text-xs text-slate-500 group-data-[stacked]/att:inline">Entradas: </span>{{ m.recorded ? number(m.ticketsSold) : '—' }}
                  </td>
                  <td class="px-2 py-2 text-right tabular-nums group-data-[stacked]/att:p-0 group-data-[stacked]/att:text-left">
                    <span class="hidden text-xs text-slate-500 group-data-[stacked]/att:inline">Recaudación: </span>{{ m.recorded ? money(m.revenueCents) : '—' }}
                  </td>
                  <td class="whitespace-nowrap py-2 pl-2 text-right group-data-[stacked]/att:ml-auto group-data-[stacked]/att:p-0">
                    <button type="button" :class="m.recorded ? 'btn-ghost' : 'btn-secondary'" class="btn-sm" @click="open(m)">
                      <Icon :icon="m.recorded ? 'pen' : 'ticket'" class="mr-1.5 h-3 w-3" />{{ m.recorded ? 'Editar' : 'Apuntar' }}
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </FitBox>
        </section>
      </template>
    </template>

    <Modal :open="editing !== null" :title="editing ? `Taquilla · ${fixture(editing)}` : 'Taquilla'" size="lg" @close="editing = null">
      <form v-if="editing" id="attendance-form" class="space-y-4" novalidate @submit.prevent="save">
        <p class="text-xs text-slate-500">{{ formatKickoff(editing.match.kickoffAt) }} · {{ editing.teamName }} {{ editing.isHome ? 'en casa' : 'fuera' }}</p>
        <Alert v-if="formError" kind="error">{{ formError }}</Alert>

        <label class="block max-w-xs">
          <span class="label">Asistentes</span>
          <input v-model="form.spectators" type="text" inputmode="numeric" class="input w-full tabular-nums" :aria-invalid="spectatorsInvalid" placeholder="Sin contar" />
          <span class="mt-1 block text-xs text-slate-500">Toda la gente que vino, con o sin entrada (socios, invitados...).</span>
        </label>

        <fieldset>
          <legend class="label">Entradas</legend>
          <ul class="space-y-3">
            <li v-for="(line, index) in form.lines" :key="line.key" class="@container rounded-lg border border-line p-3">
              <div class="grid grid-cols-2 items-end gap-2 @lg:grid-cols-[minmax(0,1fr)_6.5rem_6.5rem_auto]">
                <label class="col-span-2 min-w-0 @lg:col-span-1">
                  <span class="label">Tipo de entrada</span>
                  <input v-model="line.name" type="text" maxlength="60" class="input w-full" :aria-invalid="lineInvalid(line).name" placeholder="General, socios, niños..." />
                </label>
                <label class="min-w-0">
                  <span class="label">Precio (€)</span>
                  <input v-model="line.price" type="text" inputmode="decimal" class="input w-full tabular-nums" :aria-invalid="lineInvalid(line).price" placeholder="0" />
                </label>
                <label class="min-w-0">
                  <span class="label">Vendidas</span>
                  <input v-model="line.sold" type="text" inputmode="numeric" class="input w-full tabular-nums" :aria-invalid="lineInvalid(line).sold" placeholder="0" />
                </label>
                <button type="button" class="btn-ghost-danger btn-sm col-span-2 justify-self-end @lg:col-span-1 @lg:mb-1" :aria-label="`Quitar ${line.name || `la línea ${index + 1}`}`" @click="form.lines.splice(index, 1)">
                  <Icon icon="trash" class="h-3 w-3" /><span class="ml-1.5 @lg:sr-only">Quitar</span>
                </button>
              </div>
              <p class="mt-1.5 text-right text-xs tabular-nums text-slate-500">
                {{ lineAmount(line) !== null ? money(lineAmount(line) ?? 0) : '—' }}
              </p>
            </li>
          </ul>
          <button v-if="form.lines.length < MAX_TICKET_TYPES" type="button" class="btn-ghost btn-sm mt-2" @click="addLine">
            <Icon icon="plus" class="mr-1.5 h-3 w-3" />Añadir tipo de entrada
          </button>
          <p class="mt-2 text-sm text-slate-700">
            <span class="font-semibold tabular-nums">{{ number(formTotals.tickets) }}</span> entradas ·
            <span class="font-semibold tabular-nums">{{ money(formTotals.revenue) }}</span>
          </p>
        </fieldset>

        <label class="block">
          <span class="label">Notas</span>
          <textarea v-model="form.notes" rows="2" maxlength="500" class="input w-full" placeholder="Lluvia, partido de feria, entradas regaladas..." />
        </label>
      </form>

      <template #footer>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <button v-if="editing?.recorded" type="button" class="btn-ghost-danger mr-auto" :disabled="busy" @click="remove">Borrar</button>
          <button type="button" class="btn-ghost" :disabled="busy" @click="editing = null">Cancelar</button>
          <button type="submit" form="attendance-form" class="btn-primary" v-busy="busy" :disabled="busy">Guardar</button>
        </div>
      </template>
    </Modal>
  </div>
</template>
