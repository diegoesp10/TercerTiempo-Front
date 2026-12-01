<script setup lang="ts">
import { computed, defineAsyncComponent, h, ref, shallowRef } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import { type AgendaEntry, mergeAgenda } from '@/components/personal/agenda';
import OwnToolsLocked from '@/components/personal/OwnToolsLocked.vue';
import Alert from '@/components/ui/Alert.vue';
import Spinner from '@/components/ui/Spinner.vue';
import { useAccountLicense } from '@/composables/useAccountLicense';
import { useAsync } from '@/composables/useAsync';
import { useLazyMount } from '@/composables/useLazyMount';
import { useAuthStore } from '@/stores/auth';
import type { ExerciseDto, MatchDto, PlannedSessionDto, SquadAgendaItemDto, SquadSummaryDto, TrainingSummaryDto } from '@/types/api';
import { toDateKey } from '@/utils/format';

// El calendario (FullCalendar) va en su propio trozo, con un hueco del alto del mes (o de la lista, en el móvil).
const AgendaCalendar = defineAsyncComponent({
  loader: () => import('@/components/personal/AgendaCalendar.vue'),
  loadingComponent: { render: () => h('div', { class: 'skeleton h-96 rounded-xl sm:h-[39.5rem]', role: 'status', 'aria-label': 'Cargando el calendario…' }) },
  delay: 0,
});
// Las ventanas se descargan la primera vez que se abren.
const PlannedSessionModal = defineAsyncComponent(() => import('@/components/personal/PlannedSessionModal.vue'));
const AgendaPlanChooser = defineAsyncComponent(() => import('@/components/personal/AgendaPlanChooser.vue'));
const TrainingPlanModal = defineAsyncComponent(() => import('@/components/trainings/TrainingPlanModal.vue'));

/**
 * La Agenda del técnico: en un calendario, sus sesiones propias (su cuaderno, sin jugadores ni asistencia) y, si forma
 * parte del cuerpo técnico de alguna plantilla, también los partidos y los entrenamientos de cada una, como en la agenda
 * de la plantilla. Sin plantillas (cuenta sin club), solo lo suyo.
 */
const auth = useAuthStore();
const router = useRouter();
const license = useAccountLicense();
const squads = computed<SquadSummaryDto[]>(() => auth.coachSquads);

// El catálogo (tipos, duraciones) y su biblioteca, una vez.
const { data, loading, error } = useAsync(() => Promise.all([api.trainings.catalog(), api.personal.exercises()]), { redirectOnError: false });
const catalog = computed(() => data.value?.[0] ?? null);
const library = computed(() => data.value?.[1] ?? []);

// Lo de los días que se ven. Al entrar se pide de una vez una ventana que cubre el mes del calendario de hoy (sea cual sea
// la vista, la de hoy cabe en él); mientras el calendario se mueva dentro de ella, se filtra lo que ya hay y, fuera, se
// pide el tramo que enseña. Así, con varias plantillas, moverse por el mes no hace una petición por plantilla cada vez.
type DayRange = { from: string; to: string };
interface Loaded {
  range: DayRange;
  sessions: PlannedSessionDto[];
  squads: { squad: SquadSummaryDto; items: SquadAgendaItemDto[] }[];
  errors: string[];
}

function shiftDays(days: number, from = new Date()) {
  const date = new Date(from);
  date.setDate(date.getDate() + days);
  return date;
}
function monthWindow(): DayRange {
  const today = new Date();
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  const gridStart = shiftDays(-((first.getDay() + 6) % 7), first);
  return { from: toDateKey(gridStart), to: toDateKey(shiftDays(41, gridStart)) };
}
const contains = (outer: DayRange, inner: DayRange) => inner.from >= outer.from && inner.to <= outer.to;

async function fetchRange(range: DayRange): Promise<Loaded> {
  const list = squads.value;
  const [own, ...perSquad] = await Promise.allSettled([
    api.personal.planned(range.from, range.to),
    ...list.map((squad) => api.trainings.agenda(squad.id, range.from, range.to)),
  ]);
  const errors: string[] = [];
  if (own.status === 'rejected') errors.push(`Tus sesiones: ${errorMessage(own.reason)}`);
  const bySquad = list.map((squad, i) => {
    const result = perSquad[i]!;
    if (result.status === 'rejected') errors.push(`${squad.teamName}: ${errorMessage(result.reason)}`);
    return { squad, items: result.status === 'fulfilled' ? result.value : [] };
  });
  return { range, sessions: own.status === 'fulfilled' ? own.value : [], squads: bySquad, errors };
}

// Dos tramos: la ventana del mes de hoy (base) y el último que se ha visto fuera de ella (outside). Cada uno lleva su
// contador: una respuesta vieja de uno no pisa la nueva, y pedir fuera no descarta la ventana que aún está llegando.
const base = shallowRef<Loaded | null>(null);
const outside = shallowRef<Loaded | null>(null);
const range = ref<DayRange | null>(null);
const pending = ref({ base: 0, outside: 0 });
const calls = { base: 0, outside: 0 };

async function fetchInto(target: 'base' | 'outside', window: DayRange) {
  const call = ++calls[target];
  pending.value = { ...pending.value, [target]: pending.value[target] + 1 };
  try {
    const loaded = await fetchRange(window);
    if (call !== calls[target]) return;
    if (target === 'base') base.value = loaded;
    else outside.value = loaded;
  } finally {
    pending.value = { ...pending.value, [target]: pending.value[target] - 1 };
  }
}
// La primera vez, el mes de hoy y lo que pide el calendario (como mucho, lo que deja la API: 120 días).
function widen(next: DayRange): DayRange {
  const month = monthWindow();
  const wide = { from: next.from < month.from ? next.from : month.from, to: next.to > month.to ? next.to : month.to };
  const days = (new Date(wide.to).getTime() - new Date(wide.from).getTime()) / 86_400_000;
  return days <= 119 ? wide : next;
}
// La ventana del mes, pedida (aunque aún no haya llegado) o ya cargada.
let baseWindow: DayRange | null = null;
const inBase = (r: DayRange) => !!base.value && contains(base.value.range, r);

function onRange(next: DayRange) {
  if (range.value?.from === next.from && range.value?.to === next.to) return;
  range.value = next;
  if (!baseWindow) {
    baseWindow = widen(next);
    return void fetchInto('base', baseWindow);
  }
  if (contains(baseWindow, next)) return;
  if (outside.value && contains(outside.value.range, next)) return;
  void fetchInto('outside', next);
}
// Tras guardar algo, que puede ser de otro día que el que se ve (una sesión movida a la semana que viene): se vuelve a
// pedir la ventana del mes y, si se está fuera de ella, el tramo que se ve; si no, el de fuera se olvida y se volverá a
// pedir al ir allí.
function refresh() {
  if (baseWindow) void fetchInto('base', baseWindow);
  const current = range.value;
  if (current && !(baseWindow && contains(baseWindow, current))) return void fetchInto('outside', current);
  calls.outside++;
  outside.value = null;
}

const shown = computed<Loaded | null>(() => {
  if (!range.value) return null;
  if (inBase(range.value)) return base.value;
  if (outside.value && contains(outside.value.range, range.value)) return outside.value;
  return null;
});
const refreshing = computed(() => {
  if (!range.value) return false;
  return baseWindow && contains(baseWindow, range.value) ? pending.value.base > 0 : pending.value.outside > 0;
});
const entries = computed<AgendaEntry[]>(() => {
  const loaded = shown.value;
  if (!loaded || !range.value) return [];
  const { from, to } = range.value;
  const inRange = (startsAt: string) => {
    const day = toDateKey(new Date(startsAt));
    return day >= from && day <= to;
  };
  return mergeAgenda(
    loaded.sessions.filter((s) => inRange(s.startsAt)),
    loaded.squads.map(({ squad, items }) => ({ squad, items: items.filter((i) => inRange(i.startsAt)) })),
  );
});
const loadErrors = computed(() => shown.value?.errors ?? []);

// Ventanas: la sesión propia (nueva o la pulsada), qué preparar en un hueco y el entrenamiento de una plantilla.
const sessionOpen = ref(false);
const editing = ref<PlannedSessionDto | null>(null);
const proposedDate = ref<string | null>(null);
const proposedTime = ref<string | null>(null);
const chooserOpen = ref(false);
const chooserSquadsOnly = ref(false);
const trainingSquad = ref<SquadSummaryDto | null>(null);
const trainingOpen = ref(false);
const squadLibrary = ref<ExerciseDto[]>([]);
const squadLibraryError = ref<string | null>(null);

const sessionMounted = useLazyMount(sessionOpen);
const chooserMounted = useLazyMount(chooserOpen);
const trainingMounted = useLazyMount(trainingOpen);

function openOwn() {
  chooserOpen.value = false;
  editing.value = null;
  sessionOpen.value = true;
}
// Un hueco: sin plantillas, directamente la sesión propia; con ellas, se elige qué preparar.
function planAt(date: string | null, time: string | null = null) {
  proposedDate.value = date;
  proposedTime.value = time;
  if (squads.value.length === 0) return openOwn();
  chooserSquadsOnly.value = false;
  chooserOpen.value = true;
}
function newTraining() {
  proposedDate.value = null;
  proposedTime.value = null;
  if (squads.value.length === 1) return void openSquadTraining(squads.value[0]!);
  chooserSquadsOnly.value = true;
  chooserOpen.value = true;
}
// El entrenamiento de una plantilla se prepara con la biblioteca de esa plantilla, como en su agenda.
async function openSquadTraining(squad: SquadSummaryDto) {
  chooserOpen.value = false;
  squadLibraryError.value = null;
  try {
    squadLibrary.value = trainingSquad.value?.id === squad.id ? squadLibrary.value : await api.trainings.exercises(squad.id);
  } catch (e) {
    squadLibrary.value = [];
    squadLibraryError.value = `No se ha podido cargar la biblioteca de ${squad.teamName}: ${errorMessage(e)}. Puedes escribir los ejercicios sueltos.`;
  }
  trainingSquad.value = squad;
  trainingOpen.value = true;
}

function openSession(session: PlannedSessionDto) {
  editing.value = session;
  sessionOpen.value = true;
}
// Lo de una plantilla se abre en ella: el entrenamiento, en su agenda; el partido, en su página (antes de jugarse, en la
// convocatoria).
function openTraining(squad: SquadSummaryDto, training: TrainingSummaryDto) {
  void router.push({ name: 'squad-trainings', params: { squadId: squad.id }, query: { sesion: training.id } });
}
function openMatch(squad: SquadSummaryDto, match: MatchDto) {
  const played = match.status === 'Played' || new Date(match.kickoffAt).getTime() <= Date.now();
  void router.push({ name: 'sheet', params: { squadId: squad.id, matchId: match.id }, query: played ? {} : { tab: 'convocatoria' } });
}

function onSaved() {
  sessionOpen.value = false;
  refresh();
}
function onDeleted(id: string) {
  sessionOpen.value = false;
  const drop = (loaded: Loaded | null) => (loaded ? { ...loaded, sessions: loaded.sessions.filter((s) => s.id !== id) } : loaded);
  base.value = drop(base.value);
  outside.value = drop(outside.value);
}
function onTrainingCreated() {
  trainingOpen.value = false;
  refresh();
}
</script>

<template>
  <OwnToolsLocked v-if="license.locked.value" :individual="license.individual.value" what="Tu agenda" />
  <Spinner v-else-if="loading && !data" />
  <Alert v-else-if="error" kind="error">{{ error }}</Alert>

  <template v-else-if="data">
    <div class="mb-4 flex flex-wrap items-center justify-end gap-2">
      <button v-if="squads.length" type="button" class="btn-secondary" @click="newTraining"><Icon icon="people-group" class="mr-1.5 h-3.5 w-3.5" />Nuevo entrenamiento</button>
      <button type="button" class="btn-primary" @click="openOwn"><Icon icon="plus" class="mr-1.5 h-3.5 w-3.5" />Nueva sesión</button>
    </div>

    <Alert v-for="message in loadErrors" :key="message" kind="warning" class="mb-4">{{ message }}</Alert>
    <Alert v-if="squadLibraryError" kind="warning" class="mb-4">{{ squadLibraryError }}</Alert>

    <div class="card" :class="refreshing ? 'is-refreshing' : ''">
      <AgendaCalendar
        :entries="entries"
        :with-squads="squads.length > 0"
        :multi-squad="squads.length > 1"
        :selected-id="sessionOpen ? editing?.id ?? null : null"
        @range="onRange"
        @session="openSession"
        @training="openTraining"
        @match="openMatch"
        @plan="planAt"
      />
      <p class="mt-1 text-xs text-slate-500">
        <template v-if="squads.length">Pulsa un hueco para preparar ahí una sesión tuya o un entrenamiento; un entrenamiento o un partido se abren en su plantilla (sus ejercicios y la lista, o la convocatoria).</template>
        <template v-else>Pulsa un hueco para planificar ahí una sesión, o una sesión para cambiarla. Cuando entres en un club, aquí verás también los partidos y los entrenamientos de tu plantilla.</template>
      </p>
    </div>

    <PlannedSessionModal
      v-if="sessionMounted"
      :open="sessionOpen"
      :session="editing"
      :date="editing ? null : proposedDate"
      :time="editing ? null : proposedTime"
      :library="library"
      :catalog="catalog"
      @close="sessionOpen = false"
      @saved="onSaved"
      @deleted="onDeleted"
    />
    <AgendaPlanChooser
      v-if="chooserMounted"
      :open="chooserOpen"
      :squads="squads"
      :date="proposedDate"
      :time="proposedTime"
      :squads-only="chooserSquadsOnly"
      @close="chooserOpen = false"
      @own="openOwn"
      @squad="openSquadTraining"
    />
    <TrainingPlanModal
      v-if="trainingMounted && trainingSquad"
      :open="trainingOpen"
      :squad-id="trainingSquad.id"
      :date="proposedDate"
      :time="proposedTime"
      :library="squadLibrary"
      :catalog="catalog"
      @close="trainingOpen = false"
      @created="onTrainingCreated"
    />
  </template>
</template>
