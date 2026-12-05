<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import InfoTip from '@/components/ui/InfoTip.vue';
import Modal from '@/components/ui/Modal.vue';
import SearchSelect, { type SelectOption } from '@/components/ui/SearchSelect.vue';
import type { ChoiceOption } from '@/components/ui/choice';
import { fixtureName, ownCaption } from '@/components/attendance/ownMatch';
import { formatKickoff, formatMoney } from '@/utils/format';
import type { MatchAttendanceDto } from '@/types/attendance';

// Exportar la taquilla para una hoja de cálculo: un partido, los que se marquen o toda la temporada (o la del equipo del
// filtro). El archivo lo arma la API; aquí solo se elige qué entra y se le pone el mismo nombre que ella.
const props = withDefaults(
  defineProps<{
    open: boolean;
    /** Los partidos con taquilla apuntada (los del equipo del filtro, si hay uno). */
    matches: MatchAttendanceDto[];
    teamId: string | null;
    teamName: string | null;
    seasonLabel: string | null;
    /** El partido elegido en la página: si tiene taquilla, sale de entrada en «Un partido». */
    preferredId: string | null;
    currency?: string;
    /** Varios equipos en el club: cada partido dice de cuál es. */
    showTeam?: boolean;
  }>(),
  { currency: 'EUR', showTeam: false },
);
const emit = defineEmits<{ close: [] }>();

type Scope = 'one' | 'some' | 'season';
const scope = ref<Scope>('season');
const oneId = ref<string | null>(null);
const chosen = ref<string[]>([]);
const busy = ref(false);
const error = ref<string | null>(null);

// Del más reciente al más antiguo, como se buscan.
const list = computed(() => [...props.matches].sort((a, b) => Date.parse(b.match.kickoffAt) - Date.parse(a.match.kickoffAt)));
const fixture = (m: MatchAttendanceDto) => fixtureName(m.match, m.own);
const result = (m: MatchAttendanceDto) =>
  m.match.homeGoals !== null && m.match.awayGoals !== null ? `${m.match.homeGoals} - ${m.match.awayGoals}` : null;
const money = (cents: number) => formatMoney(cents, props.currency);
const people = (m: MatchAttendanceDto) => `${(m.spectators ?? 0).toLocaleString('es-ES')} ${m.spectators === 1 ? 'persona' : 'personas'}`;
const details = (m: MatchAttendanceDto) =>
  [formatKickoff(m.match.kickoffAt), m.own ? ownCaption(m.own) : m.match.matchday > 0 ? `Jornada ${m.match.matchday}` : null, props.showTeam ? m.teamName : null]
    .filter(Boolean)
    .join(' · ');

const scopeOptions = computed<ChoiceOption<Scope>[]>(() => [
  { value: 'one', label: 'Un partido', title: 'Solo el partido que elijas' },
  { value: 'some', label: 'Seleccionados', title: 'Los partidos que marques', count: chosen.value.length || undefined },
  { value: 'season', label: 'Toda la temporada', title: 'Todos los partidos con taquilla apuntada' },
]);

const matchOptions = computed<SelectOption[]>(() =>
  list.value.map((m) => ({ value: m.matchId, label: result(m) ? `${fixture(m)} (${result(m)})` : fixture(m), hint: details(m) })),
);

// Cada vez que se abre: el partido elegido en la página, si tiene taquilla; si no, toda la temporada.
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    error.value = null;
    const preferred = list.value.find((m) => m.matchId === props.preferredId) ?? null;
    scope.value = preferred ? 'one' : 'season';
    oneId.value = (preferred ?? list.value[0])?.matchId ?? null;
    chosen.value = preferred ? [preferred.matchId] : [];
  },
  { immediate: true },
);

const allChosen = computed(() => list.value.length > 0 && chosen.value.length === list.value.length);
function toggle(matchId: string, on: boolean) {
  chosen.value = on ? [...chosen.value, matchId] : chosen.value.filter((id) => id !== matchId);
}
function chooseAll(on: boolean) {
  chosen.value = on ? list.value.map((m) => m.matchId) : [];
}

// Los partidos que van al archivo: null = toda la temporada.
const ids = computed<string[] | null>(() => {
  if (scope.value === 'season') return null;
  if (scope.value === 'one') return oneId.value ? [oneId.value] : [];
  return list.value.filter((m) => chosen.value.includes(m.matchId)).map((m) => m.matchId);
});
const canExport = computed(() => list.value.length > 0 && (ids.value === null || ids.value.length > 0));

const seasonText = computed(() => props.seasonLabel ?? 'actual');
const summary = computed(() => {
  const n = list.value.length;
  return `${n} ${n === 1 ? 'partido' : 'partidos'} con taquilla apuntada en la temporada ${seasonText.value}${props.teamName ? `, de ${props.teamName}` : ''}.`;
});

// El mismo nombre que pone la API: «Taquilla Local - Visitante dd-mm-aaaa» con uno (uno propio sin rival, por su nombre),
// la temporada con cuántos con varios y la temporada sola con todos. La fecha, la de España.
const spainDay = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric' });
const safe = (name: string) => name.replace(/[\\/:*?"<>|\p{Cc}]/gu, '-');
function fileName(selected: string[] | null) {
  if (selected?.length === 1) {
    const m = list.value.find((x) => x.matchId === selected[0]);
    if (m) return `${safe(`Taquilla ${fixture(m)} ${spainDay.format(new Date(m.match.kickoffAt)).replace(/\//g, '-')}`)}.csv`;
  }
  const season = (props.seasonLabel ?? 'temporada').replace(/\//g, '-');
  const count = selected ? ` (${selected.length} ${selected.length === 1 ? 'partido' : 'partidos'})` : '';
  return `${safe(`Taquilla ${props.teamName ?? 'del club'} ${season}${count}`)}.csv`;
}

async function download() {
  if (!canExport.value || busy.value) return;
  busy.value = true;
  error.value = null;
  const selected = ids.value;
  try {
    const blob = await api.attendance.export(props.teamId, selected);
    const url = URL.createObjectURL(new Blob([blob], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName(selected);
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    emit('close');
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Modal :open="open" title="Exportar la taquilla" size="md" @close="emit('close')">
    <div class="space-y-4">
      <div class="flex items-start gap-2">
        <p class="min-w-0 flex-1 text-sm text-slate-700">{{ summary }}</p>
        <InfoTip label="Qué lleva el archivo">
          Un archivo para Excel o cualquier hoja de cálculo: una línea por cada tipo de entrada de cada partido (fecha,
          jornada o tipo de partido, rival, resultado, asistentes, sin entrada, precio, vendidas e importe, con las notas) y una última con
          los totales. Solo salen los partidos en casa con la taquilla apuntada<template v-if="teamName"> del equipo que
          tienes elegido</template>.
        </InfoTip>
      </div>

      <ChoiceToggle v-model="scope" :options="scopeOptions" label="Qué partidos exportar" min-item="7.5rem" :disabled="busy" />

      <div v-if="scope === 'one'">
        <label class="label" for="attendance-export-match">Partido</label>
        <SearchSelect
          id="attendance-export-match"
          :model-value="oneId"
          :options="matchOptions"
          placeholder="Elige un partido"
          aria-label="Partido que exportar"
          :disabled="busy"
          @update:model-value="oneId = $event === null ? null : String($event)"
        />
      </div>

      <div v-else-if="scope === 'some'">
        <div class="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p class="text-sm text-slate-700" aria-live="polite">
            <span class="font-semibold tabular-nums">{{ chosen.length }}</span> de {{ list.length }} marcados
          </p>
          <div class="flex flex-wrap gap-1">
            <button type="button" class="btn-ghost btn-sm" :disabled="busy || allChosen" @click="chooseAll(true)">Marcar todos</button>
            <button type="button" class="btn-ghost btn-sm" :disabled="busy || chosen.length === 0" @click="chooseAll(false)">Quitar todos</button>
          </div>
        </div>
        <ul class="max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line">
          <li v-for="m in list" :key="m.matchId">
            <!-- Estrecha, las cifras van debajo del partido; con sitio, a la derecha. -->
            <label class="@container flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-surface-2">
              <input
                type="checkbox"
                class="mt-0.5 h-4 w-4 shrink-0 accent-brand-500"
                :checked="chosen.includes(m.matchId)"
                :disabled="busy"
                @change="toggle(m.matchId, ($event.target as HTMLInputElement).checked)"
              />
              <span class="min-w-0 flex-1 @xs:flex @xs:items-start @xs:gap-3">
                <span class="block min-w-0 @xs:flex-1">
                  <span class="block break-words text-sm font-medium text-slate-900">
                    {{ fixture(m) }}<span v-if="result(m)" class="ml-1.5 whitespace-nowrap font-figures tabular-nums text-slate-600">{{ result(m) }}</span>
                  </span>
                  <span class="block text-xs text-slate-500">{{ details(m) }}</span>
                </span>
                <span class="mt-0.5 block text-xs tabular-nums text-slate-600 @xs:mt-0 @xs:shrink-0 @xs:text-right">
                  <span class="whitespace-nowrap @xs:block">{{ people(m) }}</span><span class="@xs:hidden"> · </span><span class="whitespace-nowrap @xs:block">{{ money(m.revenueCents) }}</span>
                </span>
              </span>
            </label>
          </li>
        </ul>
      </div>

      <p v-else class="text-sm text-slate-700">
        Todos los partidos con taquilla apuntada, del más antiguo al más reciente.
      </p>

      <Alert v-if="error" kind="error">{{ error }}</Alert>
    </div>

    <template #footer>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <button type="button" class="btn-ghost" :disabled="busy" @click="emit('close')">Cancelar</button>
        <button
          type="button"
          class="btn-primary"
          v-busy="busy"
          :disabled="busy || !canExport"
          :title="canExport ? undefined : scope === 'some' ? 'Marca al menos un partido' : 'Elige un partido'"
          @click="download"
        >
          <Icon icon="download" class="mr-1.5 h-3.5 w-3.5" />Exportar
        </button>
      </div>
    </template>
  </Modal>
</template>
