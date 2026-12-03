<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import { ApiError, errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import FitBox from '@/components/ui/FitBox.vue';
import InfoTip from '@/components/ui/InfoTip.vue';
import Modal from '@/components/ui/Modal.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import Spinner from '@/components/ui/Spinner.vue';
import StatCard from '@/components/ui/StatCard.vue';
import TeamCrest from '@/components/teams/TeamCrest.vue';
import DoorLinkModal from '@/components/attendance/DoorLinkModal.vue';
import ExportAttendanceModal from '@/components/attendance/ExportAttendanceModal.vue';
import HomeMatchCalendar from '@/components/attendance/HomeMatchCalendar.vue';
import OwnMatchModal from '@/components/attendance/OwnMatchModal.vue';
import TicketTypesModal from '@/components/attendance/TicketTypesModal.vue';
import type { ChoiceOption } from '@/components/ui/choice';
import { fixtureName, hasNoRival, ownCaption, ownKindLabel } from '@/components/attendance/ownMatch';
import { centsToEuros, eurosToCents } from '@/components/passes/passes';
import { boxOfficeDevice } from '@/composables/useBoxOffice';
import { confirmDialog } from '@/composables/useConfirm';
import { useAsync } from '@/composables/useAsync';
import { useLivePoll } from '@/composables/useLivePoll';
import { useSort } from '@/composables/useSort';
import { useAuthStore } from '@/stores/auth';
import type { BoxOfficeDto, ClubAttendanceDto, MatchAttendanceDto, TicketTypeInput } from '@/types/attendance';
import { formatDayHeading, formatKickoff, formatMoney, formatTime } from '@/utils/format';

const MAX_TICKET_TYPES = 10;
const MAX_COUNT = 100_000;
// Con una taquilla abierta, lo que se cuenta en la puerta aparece aquí solo.
const LIVE_EVERY_MS = 15_000;

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
// Sin la licencia del club vigente la taquilla no se ve (lo apuntado se conserva): en vez del error, el camino a renovarla.
const LICENSE_REQUIRED = 'attendance.license_required';
const needsLicense = ref(false);
const { data, loading, error, run } = useAsync(async () => {
  needsLicense.value = false;
  try {
    return await api.attendance.get();
  } catch (e) {
    needsLicense.value = e instanceof ApiError && e.code === LICENSE_REQUIRED;
    throw e;
  }
}, { immediate: auth.isClub, redirectOnError: false });
const attendance = computed<ClubAttendanceDto | null>(() => data.value);
const currency = computed(() => attendance.value?.currency ?? 'EUR');
const money = (cents: number) => formatMoney(cents, currency.value);
const number = (value: number) => value.toLocaleString('es-ES');
const notice = ref<string | null>(null);

// --- Equipo (si el club tiene más de uno) ---
const teamId = ref('');
const teams = computed(() => attendance.value?.teams ?? []);
const selectedTeam = computed(() => teams.value.find((t) => t.teamId === teamId.value) ?? null);
const homeMatches = computed(() => (attendance.value?.matches ?? []).filter((m) => !teamId.value || m.teamId === teamId.value));

const fixture = (m: MatchAttendanceDto) => fixtureName(m.match, m.own);
const result = (m: MatchAttendanceDto) =>
  m.match.homeGoals !== null && m.match.awayGoals !== null ? `${m.match.homeGoals} - ${m.match.awayGoals}` : null;
const offField = (m: MatchAttendanceDto) => m.match.status === 'Cancelled' || m.match.status === 'Postponed';

// --- El partido elegido (en la tabla o en el calendario): arriba y en el resumen. Sin elegir, arriba va el de hoy (o el
// que tenga la taquilla abierta), si no el próximo, si no el último; y el resumen es lo que va de temporada. ---
const pickedId = ref<string | null>(null);
const picked = computed(() => homeMatches.value.find((m) => m.matchId === pickedId.value) ?? null);
const featured = computed(() => defaultMatch(homeMatches.value));
const selected = computed(() => picked.value ?? featured.value);
const hero = ref<HTMLElement | null>(null);

function defaultMatch(list: MatchAttendanceDto[]) {
  const next = list
    .filter((m) => !m.started && !offField(m))
    .sort((a, b) => Date.parse(a.match.kickoffAt) - Date.parse(b.match.kickoffAt))[0];
  return list.find((m) => m.isOpen) ?? list.find((m) => m.isToday && !offField(m)) ?? next ?? list[0] ?? null;
}
// Al volver de la taquilla en directo llega el partido en la dirección: se elige una vez, al cargar.
let askedPicked = false;
watch(
  homeMatches,
  (list) => {
    if (pickedId.value && !list.some((m) => m.matchId === pickedId.value)) pickedId.value = null;
    if (askedPicked || list.length === 0) return;
    askedPicked = true;
    const asked = typeof route.query.partido === 'string' ? list.find((m) => m.matchId === route.query.partido) : undefined;
    if (asked) pickedId.value = asked.matchId;
  },
  { immediate: true },
);

function pick(matchId: string, scroll = false) {
  pickedId.value = matchId;
  if (scroll) hero.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function unpick() {
  pickedId.value = null;
  if (route.query.partido) void router.replace({ query: { ...route.query, partido: undefined } });
}

type HeroState = 'open' | 'today' | 'closedToday' | 'upcoming' | 'recorded' | 'pending' | 'off';
const heroState = computed<HeroState | null>(() => {
  const m = selected.value;
  if (!m) return null;
  if (m.isOpen) return 'open';
  if (offField(m)) return 'off';
  if (m.isToday) return m.recorded ? 'closedToday' : 'today';
  if (!m.started) return 'upcoming';
  return m.recorded ? 'recorded' : 'pending';
});
// El enlace de la puerta: hasta el día siguiente al del partido (y siempre para quitar el que haya).
const doorLinkAvailable = (m: MatchAttendanceDto) => !offField(m) && (!m.started || m.isToday || m.hasDoorLink);
const liveLink = (m: MatchAttendanceDto) => ({ name: 'club-box-office', params: { matchId: m.matchId } });

// --- La temporada: los jugados (y el de hoy) en la tabla; los que faltan, en el calendario ---
const rows = computed(() => homeMatches.value.filter((m) => m.started || m.isToday || m.recorded));
const recorded = computed(() => rows.value.filter((m) => m.recorded));
const upcoming = computed(() => homeMatches.value.filter((m) => !m.started && !m.isToday && !offField(m)).length);
const pendingPlayed = computed(() => rows.value.filter((m) => m.started && !m.recorded && !offField(m)).length);
const seasonSummary = computed(() =>
  [
    `Temporada ${attendance.value?.seasonLabel ?? 'actual'}: solo los partidos en casa, que son los de vuestra taquilla.`,
    pendingPlayed.value ? `${pendingPlayed.value} ${pendingPlayed.value === 1 ? 'partido jugado está' : 'partidos jugados están'} sin apuntar.` : '',
    upcoming.value ? `${upcoming.value} ${upcoming.value === 1 ? 'partido está' : 'partidos están'} por jugar.` : '',
  ]
    .filter(Boolean)
    .join(' '),
);

// --- El resumen: lo que va de temporada (por partido apuntado o en total) o, con un partido elegido, solo ese partido ---
type SummaryView = 'average' | 'total';
const summaryView = ref<SummaryView>('average');
const summaryOptions: ChoiceOption<SummaryView>[] = [
  { value: 'average', label: 'Media por partido', title: 'Lo que da de media cada partido apuntado' },
  { value: 'total', label: 'Total', title: 'Lo que suman los partidos apuntados' },
];

interface Figures { people: number; tickets: number; free: number; revenue: number }
const season = computed(() => {
  const count = recorded.value.length;
  const total: Figures = { people: 0, tickets: 0, free: 0, revenue: 0 };
  for (const m of recorded.value) {
    total.people += m.spectators ?? 0;
    total.tickets += m.ticketsSold;
    total.free += m.freeEntries;
    total.revenue += m.revenueCents;
  }
  const average = (value: number) => (count ? Math.round(value / count) : 0);
  const mean: Figures = { people: average(total.people), tickets: average(total.tickets), free: average(total.free), revenue: average(total.revenue) };
  return { count, total, mean };
});

// Un partido sin cifras dice por qué en cada casilla, en vez de un 0 que parecería un partido sin público.
function withoutFigures(m: MatchAttendanceDto) {
  if (m.recorded) return null;
  if (offField(m)) return m.match.status === 'Cancelled' ? 'Partido cancelado' : 'Partido aplazado';
  if (m.isToday) return 'Hoy: la taquilla aún no se ha abierto';
  return m.started ? 'Sin apuntar' : 'Por jugar';
}

interface SummaryCard { key: string; label: string; value: string | null; hint?: string; accent?: boolean }
const summaryCards = computed<SummaryCard[]>(() => {
  const { count, total, mean } = season.value;
  const m = picked.value;
  if (!m) {
    const byMatch = summaryView.value === 'average';
    // La cifra grande es la que se ha elegido; debajo, la otra.
    const pair = (key: keyof Figures, format: (value: number) => string) =>
      !count
        ? { value: null }
        : byMatch
          ? { value: format(mean[key]), hint: `${format(total[key])} en total` }
          : { value: format(total[key]), hint: `${format(mean[key])} de media por partido` };
    return [
      { key: 'matches', label: 'Partidos apuntados', value: number(count), hint: rows.value.length ? `de ${number(rows.value.length)} en casa ya jugados` : 'Ninguno jugado todavía', accent: true },
      { key: 'people', label: 'Personas', ...pair('people', number) },
      { key: 'tickets', label: 'Entradas vendidas', ...pair('tickets', number) },
      { key: 'revenue', label: 'Recaudación', ...pair('revenue', money) },
    ];
  }
  const missing = withoutFigures(m);
  // Para comparar, la media de la temporada; si este es el único apuntado, la media es él mismo y no se pone.
  const compare = (key: keyof Figures, format: (value: number) => string) =>
    missing ? missing : count > 1 ? `${format(mean[key])} de media en la temporada` : undefined;
  const own = (value: number, format: (value: number) => string) => (missing ? null : format(value));
  return [
    { key: 'free', label: 'Sin entrada', value: own(m.freeEntries, number), hint: compare('free', number) },
    { key: 'people', label: 'Personas', value: own(m.spectators ?? 0, number), hint: compare('people', number) },
    { key: 'tickets', label: 'Entradas vendidas', value: own(m.ticketsSold, number), hint: compare('tickets', number) },
    { key: 'revenue', label: 'Recaudación', value: own(m.revenueCents, money), hint: compare('revenue', money) },
  ];
});

type SortKey = 'match' | 'people' | 'tickets' | 'revenue';
const { sorted, sortBy, state } = useSort<MatchAttendanceDto, SortKey>(
  rows,
  {
    match: (m) => Date.parse(m.match.kickoffAt),
    people: (m) => m.spectators,
    tickets: (m) => (m.recorded ? m.ticketsSold : null),
    revenue: (m) => (m.recorded ? m.revenueCents : null),
  },
  'match',
);

function replaceRow(updated: MatchAttendanceDto) {
  const current = attendance.value;
  if (!current) return;
  const matches = current.matches.map((m) => (m.matchId === updated.matchId ? updated : m));
  // Lo último apuntado es lo que se propone en el siguiente partido.
  const lastTickets = updated.recorded && updated.tickets.length ? updated.tickets.map((t) => ({ name: t.name, priceCents: t.priceCents })) : current.lastTickets;
  data.value = { ...current, matches, lastTickets };
}

// --- Iniciar la recaudación o preparar las entradas: tipos y precios ---
type TicketsMode = 'start' | 'prepare';
const ticketsMode = ref<TicketsMode | null>(null);
const ticketsMatch = ref<MatchAttendanceDto | null>(null);
const ticketsBusy = ref(false);
const ticketsError = ref<string | null>(null);
// Los tipos ya preparados del partido; si no hay, los de la última taquilla (lo normal es que se repitan).
const ticketsInitial = computed(() => {
  const m = ticketsMatch.value;
  if (!m) return [];
  if (m.tickets.length) return m.tickets.map((t) => ({ id: t.id, name: t.name, priceCents: t.priceCents }));
  return (attendance.value?.lastTickets ?? []).map((t) => ({ id: null, name: t.name, priceCents: t.priceCents }));
});
const ticketsLocked = computed(() => (ticketsMatch.value?.tickets ?? []).filter((t) => t.sold > 0).map((t) => t.id));

function openTickets(m: MatchAttendanceDto, mode: TicketsMode) {
  ticketsMatch.value = m;
  ticketsMode.value = mode;
  ticketsError.value = null;
}

async function confirmTickets(tickets: TicketTypeInput[]) {
  const m = ticketsMatch.value;
  if (!m || !ticketsMode.value) return;
  ticketsBusy.value = true;
  ticketsError.value = null;
  try {
    if (ticketsMode.value === 'start') {
      await api.boxOffice.open({ kind: 'club', matchId: m.matchId }, boxOfficeDevice(), tickets);
      ticketsMode.value = null;
      await router.push(liveLink(m));
      return;
    }
    await api.boxOffice.setTickets(m.matchId, tickets);
    ticketsMode.value = null;
    notice.value = `Entradas de ${fixture(m)} preparadas: el día del partido solo queda iniciar la recaudación.`;
    await run();
  } catch (e) {
    ticketsError.value = errorMessage(e);
  } finally {
    ticketsBusy.value = false;
  }
}

const reopening = ref(false);
const actionError = ref<string | null>(null);
async function reopen(m: MatchAttendanceDto) {
  reopening.value = true;
  actionError.value = null;
  try {
    await api.boxOffice.open({ kind: 'club', matchId: m.matchId }, boxOfficeDevice());
    await router.push(liveLink(m));
  } catch (e) {
    actionError.value = errorMessage(e);
  } finally {
    reopening.value = false;
  }
}

// --- El enlace de la puerta ---
const door = ref<BoxOfficeDto | null>(null);
const doorMatch = ref<MatchAttendanceDto | null>(null);
const doorBusy = ref(false);
const doorError = ref<string | null>(null);
async function openDoor(m: MatchAttendanceDto) {
  doorMatch.value = m;
  doorError.value = null;
  doorBusy.value = true;
  try {
    door.value = await api.boxOffice.get({ kind: 'club', matchId: m.matchId }, boxOfficeDevice());
  } catch (e) {
    actionError.value = errorMessage(e);
    doorMatch.value = null;
  } finally {
    doorBusy.value = false;
  }
}
async function changeDoor(action: 'create' | 'remove') {
  const m = doorMatch.value;
  if (!m) return;
  doorBusy.value = true;
  doorError.value = null;
  try {
    door.value = action === 'create' ? await api.boxOffice.createDoorLink(m.matchId) : await api.boxOffice.removeDoorLink(m.matchId);
    void run();
  } catch (e) {
    doorError.value = errorMessage(e);
  } finally {
    doorBusy.value = false;
  }
}
function closeDoor() {
  doorMatch.value = null;
  door.value = null;
}
function prepareFromDoor() {
  const m = doorMatch.value;
  closeDoor();
  if (m) openTickets(m, 'prepare');
}

// --- Apuntar o corregir a mano (con la taquilla cerrada) ---
interface TicketLine { key: number; id: string | null; name: string; price: string; sold: string }
let nextKey = 0;
const editing = ref<MatchAttendanceDto | null>(null);
const form = reactive({ free: '', notes: '', lines: [] as TicketLine[] });
const formError = ref<string | null>(null);
const formStale = ref(false);
const busy = ref(false);

// Con una taquilla abierta, la página se pone al día sola (lo que se cuenta en la puerta).
const anyOpen = computed(() => (attendance.value?.matches ?? []).some((m) => m.isOpen) && editing.value === null);
useLivePoll(async () => {
  data.value = await api.attendance.get(null, true);
}, LIVE_EVERY_MS, anyOpen);

function openCorrection(m: MatchAttendanceDto) {
  editing.value = m;
  formError.value = null;
  formStale.value = false;
  notice.value = null;
  form.free = m.recorded ? String(m.freeEntries) : '';
  form.notes = m.notes ?? '';
  // Sin apuntar: los tipos preparados o los de la última taquilla, con las vendidas por rellenar.
  const proposal = m.tickets.length
    ? m.tickets.map((t) => ({ key: nextKey++, id: t.id, name: t.name, price: centsToEuros(t.priceCents), sold: m.recorded ? String(t.sold) : '' }))
    : (attendance.value?.lastTickets ?? []).map((t) => ({ key: nextKey++, id: null, name: t.name, price: centsToEuros(t.priceCents), sold: '' }));
  form.lines = proposal.length || m.recorded ? proposal : [{ key: nextKey++, id: null, name: 'General', price: '', sold: '' }];
}

// Volver de la taquilla en directo con «Corregir a mano»: se abre la corrección de ese partido.
watch(
  attendance,
  (value) => {
    if (!value || route.query.corregir !== '1') return;
    const m = value.matches.find((x) => x.matchId === route.query.partido);
    if (m?.canRecord) openCorrection(m);
    void router.replace({ query: { ...route.query, corregir: undefined } });
  },
  { immediate: true },
);

function addLine() {
  if (form.lines.length < MAX_TICKET_TYPES) form.lines.push({ key: nextKey++, id: null, name: '', price: '', sold: '' });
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
const formTotals = computed(() => {
  const tickets = form.lines.reduce((sum, l) => sum + (parseCount(l.sold) ?? 0), 0);
  return {
    tickets,
    people: tickets + (parseCount(form.free) ?? 0),
    revenue: form.lines.reduce((sum, l) => sum + (lineAmount(l) ?? 0), 0),
  };
});
const freeInvalid = computed(() => parseCount(form.free) === undefined);
const lineInvalid = (line: TicketLine) => ({
  name: line.name.trim().length > 60 || (!line.name.trim() && (line.price.trim() !== '' || line.sold.trim() !== '')),
  price: lineCents(line) === null,
  sold: parseCount(line.sold) === undefined,
});

async function save() {
  const m = editing.value;
  if (!m) return;
  const free = parseCount(form.free);
  if (free === undefined) return void (formError.value = `Las personas sin entrada son un número entero, de 0 a ${number(MAX_COUNT)}.`);
  // Una línea sin nombre ni nada escrito no cuenta; con algo escrito y sin nombre, se pide el nombre.
  const lines = form.lines.filter((l) => l.name.trim() || l.price.trim() || l.sold.trim() || l.id !== null);
  const tickets = [];
  for (const line of lines) {
    const invalid = lineInvalid(line);
    if (!line.name.trim() || invalid.name) return void (formError.value = 'Cada tipo de entrada necesita un nombre (60 letras como mucho).');
    if (invalid.price) return void (formError.value = `El precio de «${line.name.trim()}» no es válido: en euros, con hasta dos decimales y 1.000 € como mucho.`);
    if (invalid.sold) return void (formError.value = `Las vendidas de «${line.name.trim()}» son un número entero, de 0 a ${number(MAX_COUNT)}.`);
    tickets.push({ id: line.id, name: line.name.trim(), priceCents: lineCents(line) ?? 0, sold: parseCount(line.sold) ?? 0 });
  }
  const names = tickets.map((t) => t.name.toLocaleLowerCase('es'));
  if (new Set(names).size !== names.length) return void (formError.value = 'Hay dos tipos de entrada con el mismo nombre: júntalos en una línea o cámbiale el nombre a uno.');

  busy.value = true;
  formError.value = null;
  formStale.value = false;
  try {
    const updated = await api.attendance.record(m.matchId, { freeEntries: free ?? 0, tickets, notes: form.notes.trim() || null, stamp: m.stamp });
    replaceRow(updated);
    editing.value = null;
    notice.value = `Taquilla de ${fixture(updated)} guardada.`;
  } catch (e) {
    formError.value = errorMessage(e);
    formStale.value = e instanceof ApiError && e.code === 'attendance.changed';
  } finally {
    busy.value = false;
  }
}

// Alguien siguió apuntando mientras se corregía: se cargan las cifras al día y se vuelve a empezar la corrección.
async function refreshCorrection() {
  const id = editing.value?.matchId;
  await run();
  const fresh = attendance.value?.matches.find((m) => m.matchId === id);
  if (fresh) openCorrection(fresh);
}

async function remove() {
  const m = editing.value;
  if (!m?.recorded) return;
  const ok = await confirmDialog({
    title: 'Borrar la taquilla',
    message: `Se borran las personas, las entradas, las notas y lo contado en la puerta de ${fixture(m)}. No se puede deshacer.`,
    confirmLabel: 'Borrar',
    danger: true,
  });
  if (!ok) return;
  busy.value = true;
  try {
    replaceRow(await api.attendance.remove(m.matchId));
    editing.value = null;
    notice.value = `Taquilla de ${fixture(m)} borrada.`;
  } catch (e) {
    formError.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}

// --- Partidos propios (amistosos, copa, torneos...): los que no trae la liga se añaden, cambian y borran aquí ---
const ownOpen = ref(false);
const ownMatch = ref<MatchAttendanceDto | null>(null);
function openOwn(m: MatchAttendanceDto | null) {
  ownMatch.value = m;
  ownOpen.value = true;
  notice.value = null;
  actionError.value = null;
}
async function ownSaved(row: MatchAttendanceDto) {
  const added = ownMatch.value === null;
  ownOpen.value = false;
  if (teamId.value && teamId.value !== row.teamId) teamId.value = '';
  await run();
  const listed = homeMatches.value.find((m) => m.matchId === row.matchId);
  if (listed) pick(listed.matchId, true);
  notice.value = `${fixture(row)}: ${added ? 'partido añadido a la taquilla' : 'cambios guardados'}.${listed ? '' : ' Es de otra temporada: elígela para verlo aquí.'}`;
}
async function ownRemoved(name: string) {
  ownOpen.value = false;
  await run();
  notice.value = `${name}: partido borrado, con su taquilla.`;
}

// --- Exportar: se elige un partido, varios o toda la temporada; el archivo lo arma la API, para una hoja de cálculo ---
const exportOpen = ref(false);
</script>

<template>
  <div>
    <PageHeader
      title="Taquilla"
      subtitle="La de los partidos en casa de vuestros equipos, los de la liga y los que añadáis (amistosos, copa, torneos...): el día del partido se abre y se apunta desde el móvil a cada persona que entra, o se apunta a mano después. Solo la ve la cuenta del club."
    >
      <template v-if="auth.isClub && attendance" #actions>
        <button type="button" class="btn-secondary" title="Un amistoso, uno de copa, un torneo... que no trae la liga, para llevar su taquilla" @click="openOwn(null)">
          <Icon icon="plus" class="mr-1.5 h-3.5 w-3.5" />Añadir partido
        </button>
        <button type="button" class="btn-secondary" :disabled="recorded.length === 0" :title="recorded.length === 0 ? 'Todavía no hay taquilla apuntada' : 'Descarga la taquilla de un partido, de varios o de toda la temporada para abrirla en una hoja de cálculo'" @click="exportOpen = true">
          <Icon icon="download" class="mr-1.5 h-3.5 w-3.5" />Exportar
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
      <Alert v-if="actionError" kind="error" class="mb-4">{{ actionError }}</Alert>
      <Alert v-if="notice" kind="success" class="mb-4">{{ notice }}</Alert>
      <Spinner v-if="loading && !attendance" />

      <template v-else-if="attendance">
        <label v-if="teams.length > 1" class="mb-4 block max-w-sm">
          <span class="label">Equipo</span>
          <select v-model="teamId" class="input w-full">
            <option value="">Todos los equipos del club</option>
            <option v-for="t in teams" :key="t.teamId" :value="t.teamId">{{ t.teamName }}</option>
          </select>
        </label>

        <div v-if="homeMatches.length === 0" class="card mb-4 text-sm text-slate-600">
          <p>
            No hay partidos en casa de vuestros equipos en esta temporada todavía: en cuanto la liga publique el calendario,
            aparecerán aquí. Un amistoso, uno de copa o un torneo se añade a mano y su taquilla va igual.
          </p>
          <button type="button" class="btn-primary btn-sm mt-3" @click="openOwn(null)"><Icon icon="plus" class="mr-1.5 h-3 w-3" />Añadir partido</button>
        </div>

        <div v-else class="mb-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <!-- El partido elegido -->
          <section v-if="selected" ref="hero" class="card scroll-mt-24">
            <div class="flex flex-wrap items-start gap-x-3 gap-y-2">
              <div class="flex shrink-0 items-center -space-x-1.5" aria-hidden="true">
                <TeamCrest :src="selected.match.homeTeam.crestUrl" :name="selected.match.homeTeam.name" :short-name="selected.match.homeTeam.shortName" size="md" />
                <TeamCrest v-if="!hasNoRival(selected.own)" :src="selected.match.awayTeam.crestUrl" :name="selected.match.awayTeam.name" :short-name="selected.match.awayTeam.shortName" size="md" />
              </div>
              <div class="min-w-0 flex-1 basis-48">
                <p class="text-xs font-semibold uppercase tracking-wide" :class="selected.isToday ? 'text-action' : 'text-slate-500'">
                  {{ selected.isToday ? 'Hoy' : formatDayHeading(selected.match.kickoffAt) }} · {{ formatTime(selected.match.kickoffAt) }}
                </p>
                <h2 class="break-words font-display text-lg font-bold text-slate-900">
                  {{ fixture(selected) }}<span v-if="result(selected)" class="ml-2 font-figures tabular-nums text-slate-600">{{ result(selected) }}</span>
                </h2>
                <p class="text-xs text-slate-500">
                  <template v-if="selected.own">{{ ownCaption(selected.own) }}<template v-if="selected.match.venue"> · {{ selected.match.venue }}</template></template>
                  <template v-else-if="selected.match.matchday > 0">Jornada {{ selected.match.matchday }}</template><template v-if="teams.length > 1"> · {{ selected.teamName }}</template>
                </p>
              </div>
              <Badge v-if="heroState === 'open'" tone="green"><span class="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-success" aria-hidden="true" />Abierta</Badge>
              <Badge v-else-if="heroState === 'today'" tone="blue">Hoy en casa</Badge>
              <Badge v-else-if="heroState === 'pending'" tone="amber">Sin apuntar</Badge>
              <Badge v-else-if="heroState === 'off'" tone="slate">{{ selected.match.status === 'Cancelled' ? 'Cancelado' : 'Aplazado' }}</Badge>
              <Badge v-else-if="selected.recorded" tone="slate"><Icon icon="check" class="mr-1 h-2.5 w-2.5" />Apuntada</Badge>
              <Badge v-else-if="selected.prepared" tone="slate">Preparada</Badge>
            </div>

            <!-- En estrecho, lo recaudado va debajo a todo el ancho: en un tercio, «1.520,00 €» partiría línea. -->
            <div v-if="selected.recorded || selected.isOpen" class="@container mt-4">
              <dl class="grid grid-cols-2 gap-2 rounded-lg bg-surface-2 p-3 text-center @[24rem]:grid-cols-3">
                <div class="min-w-0"><dt class="text-2xs uppercase tracking-wide text-slate-500">Personas</dt><dd class="font-figures text-xl font-extrabold tabular-nums text-slate-900">{{ number(selected.spectators ?? 0) }}</dd></div>
                <div class="min-w-0"><dt class="text-2xs uppercase tracking-wide text-slate-500">Entradas</dt><dd class="font-figures text-xl font-extrabold tabular-nums text-slate-900">{{ number(selected.ticketsSold) }}</dd></div>
                <div class="col-span-2 min-w-0 @[24rem]:col-span-1"><dt class="text-2xs uppercase tracking-wide text-slate-500">Recaudado</dt><dd class="break-words font-figures text-xl font-extrabold tabular-nums text-slate-900">{{ money(selected.revenueCents) }}</dd></div>
              </dl>
            </div>

            <p class="mt-3 text-sm text-slate-600">
              <template v-if="heroState === 'open'">La taquilla está abierta<template v-if="selected.openedAt"> desde las {{ formatTime(selected.openedAt) }}</template>: las cifras se ponen al día solas.</template>
              <template v-else-if="heroState === 'today'">Hoy se juega en casa. Inicia la recaudación cuando empiece a entrar gente: cada persona que entra es un toque en el móvil.</template>
              <template v-else-if="heroState === 'closedToday'">
                {{ selected.closedAt ? `Taquilla cerrada a las ${formatTime(selected.closedAt)}.` : 'Taquilla apuntada a mano.' }}
                Si se cerró antes de tiempo, se puede volver a abrir hoy.
              </template>
              <template v-else-if="heroState === 'upcoming'">
                La taquilla en directo se abre el día del partido. Mientras, prepara los tipos de entrada y, si cobra otra persona,
                mándale el enlace de la puerta.
                <template v-if="selected.tickets.length"> Preparadas: {{ selected.tickets.map((t) => `${t.name} ${money(t.priceCents)}`).join(', ') }}.</template>
              </template>
              <template v-else-if="heroState === 'pending'">Sin apuntar. Si contasteis las entradas en papel, apúntala a mano.</template>
              <template v-else-if="heroState === 'off'">Partido {{ selected.match.status === 'Cancelled' ? 'cancelado' : 'aplazado' }}: no se abre la taquilla.</template>
              <template v-else-if="selected.notes">«{{ selected.notes }}»</template>
            </p>

            <div class="mt-4 flex flex-wrap gap-2">
              <RouterLink v-if="heroState === 'open'" :to="liveLink(selected)" class="btn-primary"><Icon icon="ticket" class="h-3.5 w-3.5" />Ir a la taquilla en directo</RouterLink>
              <button v-if="heroState === 'today'" type="button" class="btn-primary" @click="openTickets(selected, 'start')"><Icon icon="play" class="h-3.5 w-3.5" />Iniciar la recaudación</button>
              <button v-if="heroState === 'closedToday' && selected.canOpen" type="button" class="btn-secondary" v-busy="reopening" :disabled="reopening" @click="reopen(selected)"><Icon icon="play" class="h-3.5 w-3.5" />Volver a abrir</button>
              <button v-if="heroState === 'upcoming'" type="button" class="btn-secondary" @click="openTickets(selected, 'prepare')"><Icon icon="ticket" class="h-3.5 w-3.5" />{{ selected.tickets.length ? 'Cambiar las entradas' : 'Preparar las entradas' }}</button>
              <button v-if="doorLinkAvailable(selected)" type="button" class="btn-secondary" v-busy="doorBusy && !door" :disabled="doorBusy" @click="openDoor(selected)">
                <Icon icon="link" class="h-3.5 w-3.5" />{{ selected.hasDoorLink ? 'Enlace de la puerta' : 'Enlace para la puerta' }}
              </button>
              <button v-if="selected.canRecord" type="button" :class="heroState === 'pending' ? 'btn-primary' : 'btn-ghost'" @click="openCorrection(selected)">
                <Icon icon="pen" class="h-3.5 w-3.5" />{{ selected.recorded ? 'Corregir a mano' : 'Apuntar a mano' }}
              </button>
              <button v-if="selected.own" type="button" class="btn-ghost" :title="selected.isOpen ? 'Con la taquilla abierta no se puede cambiar el partido' : undefined" @click="openOwn(selected)">
                <Icon icon="calendar-day" class="h-3.5 w-3.5" />Editar el partido
              </button>
            </div>
          </section>

          <!-- Elegir otro partido en el calendario -->
          <section class="card">
            <h2 class="mb-2 font-semibold text-slate-900">Partidos en casa</h2>
            <HomeMatchCalendar :matches="homeMatches" :selected-id="selected?.matchId ?? null" @select="pick($event)" />
          </section>
        </div>

        <!-- Resumen: lo que va de temporada o, con un partido elegido, solo ese partido -->
        <section class="@container mb-6" aria-labelledby="attendance-summary-title">
          <div class="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <div class="min-w-0 flex-1 basis-48">
              <div class="flex items-center gap-1">
                <h2 id="attendance-summary-title" class="min-w-0 break-words font-semibold text-slate-900">
                  <template v-if="picked">{{ fixture(picked) }}<span v-if="result(picked)" class="ml-1.5 font-figures tabular-nums text-slate-600">{{ result(picked) }}</span></template>
                  <template v-else>Lo que va de temporada</template>
                </h2>
                <InfoTip class="-my-1" label="Qué cifras salen en el resumen">
                  <template v-if="picked">
                    Las cifras de este partido y, debajo, la media de la temporada para compararlas. «Ver la temporada» quita
                    el partido elegido y vuelve a lo que va de temporada.
                  </template>
                  <template v-else>
                    Lo que va de temporada en los partidos en casa apuntados: «Media por partido» reparte lo de todos entre
                    los partidos apuntados y «Total» lo suma. Los partidos sin apuntar no cuentan. Elige un partido en la
                    tabla o en el calendario para ver solo sus cifras.
                  </template>
                </InfoTip>
              </div>
              <p class="text-xs text-slate-500">
                <template v-if="picked">{{ formatKickoff(picked.match.kickoffAt) }}<template v-if="teams.length > 1"> · {{ picked.teamName }}</template><template v-if="picked.isOpen"> · en directo</template></template>
                <template v-else>Temporada {{ attendance.seasonLabel ?? 'actual' }}<template v-if="selectedTeam"> · {{ selectedTeam.teamName }}</template></template>
              </p>
            </div>
            <button v-if="picked" type="button" class="btn-secondary btn-sm" title="Quitar el partido elegido y volver a lo que va de temporada" @click="unpick">
              <Icon icon="xmark" class="mr-1.5 h-3 w-3" />Ver la temporada
            </button>
            <ChoiceToggle v-else v-model="summaryView" :options="summaryOptions" label="Cifras de la temporada" size="xs" min-item="8rem" />
          </div>
          <div class="grid grid-cols-1 gap-3 @sm:grid-cols-2 @4xl:grid-cols-4">
            <StatCard v-for="card in summaryCards" :key="card.key" :label="card.label" :value="card.value" :hint="card.hint" :accent="card.accent" />
          </div>
        </section>

        <section class="card">
          <h2 class="font-semibold text-slate-900">Partidos jugados en casa</h2>
          <p class="mt-1 text-xs text-slate-500">{{ seasonSummary }}</p>

          <p v-if="rows.length === 0" class="mt-4 text-sm text-slate-500">Todavía no se ha jugado ningún partido en casa.</p>

          <!-- En ancho, tabla; si no cabe, cada partido es un bloque con sus cifras debajo. -->
          <FitBox v-else :steps="[[], ['stacked']]" class="group/att mt-3 overflow-x-hidden data-[stacked]:overflow-x-auto">
            <table class="min-w-full text-sm group-data-[stacked]/att:block">
              <thead class="text-xs uppercase tracking-wide text-slate-500 group-data-[stacked]/att:hidden">
                <tr>
                  <SortHeader class="py-2 pr-3 text-left" label="Partido" title="Fecha del partido" v-bind="state('match')" @sort="sortBy('match')" />
                  <SortHeader class="px-2 py-2 text-right" label="Personas" title="Con entrada y sin ella" v-bind="state('people')" @sort="sortBy('people')" />
                  <SortHeader class="px-2 py-2 text-right" label="Entradas" title="Entradas vendidas" v-bind="state('tickets')" @sort="sortBy('tickets')" />
                  <SortHeader class="px-2 py-2 text-right" label="Recaudación" v-bind="state('revenue')" @sort="sortBy('revenue')" />
                  <th class="py-2 pl-2" />
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 group-data-[stacked]/att:block">
                <tr
                  v-for="m in sorted"
                  :key="m.matchId"
                  :class="m.matchId === pickedId ? 'bg-brand-500/10' : ''"
                  class="group-data-[stacked]/att:flex group-data-[stacked]/att:flex-wrap group-data-[stacked]/att:items-center group-data-[stacked]/att:gap-x-4 group-data-[stacked]/att:gap-y-1 group-data-[stacked]/att:py-3"
                >
                  <td class="py-2 pr-3 group-data-[stacked]/att:basis-full group-data-[stacked]/att:p-0">
                    <button type="button" class="break-words text-left text-slate-900 hover:underline" :aria-pressed="m.matchId === pickedId" :title="`Ver ${fixture(m)} arriba y sus cifras en el resumen`" @click="pick(m.matchId, true)">
                      {{ fixture(m) }}<span v-if="result(m)" class="ml-1.5 font-figures font-semibold tabular-nums text-slate-600">{{ result(m) }}</span>
                    </button>
                    <p class="text-xs text-slate-500">
                      {{ formatKickoff(m.match.kickoffAt) }}<template v-if="teams.length > 1"> · {{ m.teamName }}</template>
                      <Badge v-if="m.own" tone="slate" class="ml-1">{{ ownKindLabel(m.own.kind) }}</Badge>
                      <Badge v-if="m.isOpen" tone="green" class="ml-1">Abierta</Badge>
                      <Badge v-else-if="m.isToday && !m.recorded" tone="blue" class="ml-1">Hoy</Badge>
                      <Badge v-else-if="!m.recorded && !offField(m)" tone="amber" class="ml-1">Sin apuntar</Badge>
                      <Badge v-else-if="offField(m)" tone="slate" class="ml-1">{{ m.match.status === 'Cancelled' ? 'Cancelado' : 'Aplazado' }}</Badge>
                    </p>
                    <p v-if="m.notes" class="mt-0.5 break-words text-xs text-slate-500">«{{ m.notes }}»</p>
                  </td>
                  <td class="px-2 py-2 text-right tabular-nums group-data-[stacked]/att:p-0 group-data-[stacked]/att:text-left">
                    <span class="hidden text-xs text-slate-500 group-data-[stacked]/att:inline">Personas: </span>{{ m.spectators !== null ? number(m.spectators) : '—' }}
                  </td>
                  <td class="px-2 py-2 text-right tabular-nums group-data-[stacked]/att:p-0 group-data-[stacked]/att:text-left">
                    <span class="hidden text-xs text-slate-500 group-data-[stacked]/att:inline">Entradas: </span>{{ m.recorded ? number(m.ticketsSold) : '—' }}
                  </td>
                  <td class="px-2 py-2 text-right tabular-nums group-data-[stacked]/att:p-0 group-data-[stacked]/att:text-left">
                    <span class="hidden text-xs text-slate-500 group-data-[stacked]/att:inline">Recaudación: </span>{{ m.recorded ? money(m.revenueCents) : '—' }}
                  </td>
                  <td class="whitespace-nowrap py-2 pl-2 text-right group-data-[stacked]/att:ml-auto group-data-[stacked]/att:p-0">
                    <RouterLink v-if="m.isOpen" :to="liveLink(m)" class="btn-secondary btn-sm"><Icon icon="ticket" class="mr-1.5 h-3 w-3" />En directo</RouterLink>
                    <button v-else-if="m.canRecord" type="button" :class="m.recorded ? 'btn-ghost' : 'btn-secondary'" class="btn-sm" @click="openCorrection(m)">
                      <Icon :icon="m.recorded ? 'pen' : 'ticket'" class="mr-1.5 h-3 w-3" />{{ m.recorded ? 'Corregir' : 'Apuntar' }}
                    </button>
                    <button v-else type="button" class="btn-ghost btn-sm" @click="pick(m.matchId, true)">Ver</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </FitBox>
        </section>
      </template>
    </template>

    <TicketTypesModal
      :open="ticketsMode !== null"
      :title="ticketsMode === 'start' ? 'Iniciar la recaudación' : 'Preparar las entradas'"
      :confirm-label="ticketsMode === 'start' ? 'Iniciar la recaudación' : 'Guardar'"
      :intro="ticketsMatch ? `${fixture(ticketsMatch)}. ${ticketsMode === 'start' ? 'Los tipos de entrada que se venden en la puerta y su precio: luego se pueden cambiar.' : 'Quedan listos para el día del partido, también para quien cobre con el enlace de la puerta.'}` : null"
      :initial="ticketsInitial"
      :locked-ids="ticketsLocked"
      :currency="currency"
      :busy="ticketsBusy"
      :error="ticketsError"
      @close="ticketsMode = null"
      @confirm="confirmTickets"
    />

    <OwnMatchModal :open="ownOpen" :match="ownMatch" :teams="teams" :team-id="teamId" @close="ownOpen = false" @saved="ownSaved" @removed="ownRemoved" />

    <ExportAttendanceModal
      :open="exportOpen"
      :matches="recorded"
      :team-id="teamId || null"
      :team-name="selectedTeam?.teamName ?? null"
      :season-label="attendance?.seasonLabel ?? null"
      :preferred-id="selected?.matchId ?? null"
      :currency="currency"
      :show-team="teams.length > 1 && !teamId"
      @close="exportOpen = false"
    />

    <DoorLinkModal
      :open="doorMatch !== null && door !== null"
      :fixture="doorMatch ? fixture(doorMatch) : ''"
      :door-token="door?.doorToken ?? null"
      :last-day="door?.doorLinkLastDay ?? null"
      :has-ticket-types="(door?.tickets.length ?? 0) > 0"
      :busy="doorBusy"
      :error="doorError"
      @close="closeDoor"
      @create="changeDoor('create')"
      @remove="changeDoor('remove')"
      @prepare="prepareFromDoor"
    />

    <Modal :open="editing !== null" :title="editing ? `Taquilla · ${fixture(editing)}` : 'Taquilla'" size="lg" @close="editing = null">
      <form v-if="editing" id="attendance-form" class="space-y-4" novalidate @submit.prevent="save">
        <p class="text-xs text-slate-500">{{ formatKickoff(editing.match.kickoffAt) }} · {{ editing.teamName }} en casa</p>
        <p v-if="editing.recorded" class="text-sm text-slate-600">
          Escribe las cifras buenas: lo contado en la puerta ya está dentro. Si mientras corriges llega algo de la puerta, te
          avisamos antes de guardar.
        </p>
        <p v-else class="text-sm text-slate-600">
          Apunta cuántas personas entraron sin entrada y las entradas vendidas de cada tipo (por ejemplo, las contadas en papel).
        </p>
        <Alert v-if="formError" kind="error">
          {{ formError }}
          <button v-if="formStale" type="button" class="mt-1 block font-medium underline" @click="refreshCorrection">Cargar las cifras al día</button>
        </Alert>

        <label class="block max-w-xs">
          <span class="label">Personas sin entrada</span>
          <input v-model="form.free" type="text" inputmode="numeric" class="input w-full tabular-nums" :aria-invalid="freeInvalid" placeholder="0" />
          <span class="mt-1 block text-xs text-slate-500">Socios, invitados, niños que no pagan...</span>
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
            <span class="font-semibold tabular-nums">{{ number(formTotals.people) }}</span> personas ·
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
