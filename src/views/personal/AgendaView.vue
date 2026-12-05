<script setup lang="ts">
import { computed, defineAsyncComponent, h, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import { type AgendaEntry, mergeAgenda } from '@/components/personal/agenda';
import OwnToolsLocked from '@/components/personal/OwnToolsLocked.vue';
import AgendaList from '@/components/trainings/AgendaList.vue';
import { useSquadDesks } from '@/components/trainings/squadDesks';
import { teamMarks } from '@/components/trainings/teamMarks';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import InfoTip from '@/components/ui/InfoTip.vue';
import Spinner from '@/components/ui/Spinner.vue';
import { useAccountLicense } from '@/composables/useAccountLicense';
import { useAsync } from '@/composables/useAsync';
import { useLazyMount } from '@/composables/useLazyMount';
import { useAuthStore } from '@/stores/auth';
import type { ExerciseDto, MatchDto, PlannedSessionDto, SquadAgendaItemDto, SquadSummaryDto, TrainingSummaryDto } from '@/types/api';
import type { AgendaCalendarItem, AgendaTeamRef } from '@/types/clubAgenda';
import { toDateKey } from '@/utils/format';

// El calendario (FullCalendar) va en su propio trozo, con un hueco del alto del mes (o de la lista, en el móvil).
const AgendaCalendar = defineAsyncComponent({
  loader: () => import('@/components/personal/AgendaCalendar.vue'),
  loadingComponent: { render: () => h('div', { class: 'skeleton h-96 rounded-xl sm:h-[39.5rem]', role: 'status', 'aria-label': 'Cargando el calendario…' }) },
  delay: 0,
});
// La asistencia solo sale con una plantilla a la vista, y las ventanas, la primera vez que se abren.
const TrainingAttendancePanel = defineAsyncComponent(() => import('@/components/trainings/attendance/TrainingAttendancePanel.vue'));
const PlannedSessionModal = defineAsyncComponent(() => import('@/components/personal/PlannedSessionModal.vue'));
const AgendaPlanChooser = defineAsyncComponent(() => import('@/components/personal/AgendaPlanChooser.vue'));
const TrainingPlanModal = defineAsyncComponent(() => import('@/components/trainings/TrainingPlanModal.vue'));
const TrainingSessionModal = defineAsyncComponent(() => import('@/components/trainings/TrainingSessionModal.vue'));
const ExerciseLibraryModal = defineAsyncComponent(() => import('@/components/trainings/ExerciseLibraryModal.vue'));
const TrialPlayersModal = defineAsyncComponent(() => import('@/components/trainings/TrialPlayersModal.vue'));

/**
 * La Agenda del técnico, la única que tiene: en un calendario, sus sesiones propias (su cuaderno, sin jugadores ni
 * asistencia) y, si forma parte del cuerpo técnico de alguna plantilla, los partidos y los entrenamientos de cada una, con
 * todo lo que antes tenía la pestaña «Agenda» de la plantilla: «Lo próximo» al lado, el entrenamiento que se abre aquí
 * mismo (sus ejercicios y la lista) y, de la plantilla elegida (o la única), su biblioteca de ejercicios, los jugadores a
 * prueba y la asistencia. Con varias plantillas se ven todas juntas o una (`?plantilla=`), y `?sesion=` abre un
 * entrenamiento: así llegan los avisos y las direcciones de la antigua pestaña. Sin plantillas (cuenta sin club), solo
 * lo suyo.
 */
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const license = useAccountLicense();
const squads = computed<SquadSummaryDto[]>(() => auth.coachSquads);
const desks = useSquadDesks();

// El catálogo (tipos, duraciones) y su biblioteca, una vez.
const { data, loading, error } = useAsync(() => Promise.all([api.trainings.catalog(), api.personal.exercises()]), { redirectOnError: false });
const catalog = computed(() => data.value?.[0] ?? null);
const library = computed(() => data.value?.[1] ?? []);

// La plantilla elegida (`?plantilla=`): con una sola, siempre esa; con varias, ninguna es verlas todas juntas.
const queryText = (value: unknown) => (typeof value === 'string' && value ? value : null);
const several = computed(() => squads.value.length > 1);
const chosen = computed<SquadSummaryDto | null>(() => {
  if (squads.value.length === 1) return squads.value[0]!;
  const id = queryText(route.query.plantilla);
  return squads.value.find((s) => s.id === id) ?? null;
});
const squadOptions = computed(() => [
  { value: '', label: 'Todas', title: 'Tus sesiones y lo de todas tus plantillas' },
  ...squads.value.map((s) => ({ value: s.id, label: s.teamName, title: `${s.competitionName} · ${s.seasonLabel}` })),
]);
function choose(id: string) {
  void router.replace({ query: { ...route.query, plantilla: id || undefined } });
}
const showsSquad = (squad: SquadSummaryDto) => !chosen.value || chosen.value.id === squad.id;

// Lo de los días que se ven. Al entrar se pide de una vez una ventana con el mes del calendario de hoy (sea cual sea la
// vista, la de hoy cabe en él) y «Lo próximo» (de dos semanas atrás a cinco por delante); mientras el calendario se
// mueva dentro de ella, se filtra lo que ya hay y, fuera, se pide el tramo que enseña. Así, con varias plantillas,
// moverse por el mes no hace una petición por plantilla cada vez.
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
const upcomingRange: DayRange = { from: toDateKey(shiftDays(-14)), to: toDateKey(shiftDays(35)) };
function baseRange(): DayRange {
  const today = new Date();
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  const gridStart = shiftDays(-((first.getDay() + 6) % 7), first);
  const month = { from: toDateKey(gridStart), to: toDateKey(shiftDays(41, gridStart)) };
  return {
    from: month.from < upcomingRange.from ? month.from : upcomingRange.from,
    to: month.to > upcomingRange.to ? month.to : upcomingRange.to,
  };
}
const contains = (outer: DayRange, inner: DayRange) => inner.from >= outer.from && inner.to <= outer.to;
const dayOf = (startsAt: string) => toDateKey(new Date(startsAt));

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

// Dos tramos: la ventana de entrada (base) y el último que se ha visto fuera de ella (outside). Cada uno lleva su
// contador: una respuesta vieja de uno no pisa la nueva, y pedir fuera no descarta la ventana que aún está llegando.
const base = shallowRef<Loaded | null>(null);
const outside = shallowRef<Loaded | null>(null);
const range = ref<DayRange | null>(null);
const pending = ref({ base: 0, outside: 0 });
const calls = { base: 0, outside: 0 };
const baseWindow = baseRange();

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
void fetchInto('base', baseWindow);

function onRange(next: DayRange) {
  if (range.value?.from === next.from && range.value?.to === next.to) return;
  range.value = next;
  if (contains(baseWindow, next)) return;
  if (outside.value && contains(outside.value.range, next)) return;
  void fetchInto('outside', next);
}
// Tras guardar algo, que puede ser de otro día que el que se ve (una sesión movida a la semana que viene): se vuelve a
// pedir la ventana de entrada y, si se está fuera de ella, el tramo que se ve; si no, el de fuera se olvida y se volverá a
// pedir al ir allí. La asistencia se vuelve a contar.
const attendanceKey = ref(0);
function refresh() {
  void fetchInto('base', baseWindow);
  attendanceKey.value++;
  const current = range.value;
  if (current && !contains(baseWindow, current)) return void fetchInto('outside', current);
  calls.outside++;
  outside.value = null;
}

const shown = computed<Loaded | null>(() => {
  if (!range.value) return null;
  if (contains(baseWindow, range.value)) return base.value;
  if (outside.value && contains(outside.value.range, range.value)) return outside.value;
  return null;
});
const refreshing = computed(() => {
  if (!range.value) return false;
  return contains(baseWindow, range.value) ? pending.value.base > 0 : pending.value.outside > 0;
});
const entries = computed<AgendaEntry[]>(() => {
  const loaded = shown.value;
  if (!loaded || !range.value) return [];
  const { from, to } = range.value;
  const inRange = (startsAt: string) => {
    const day = dayOf(startsAt);
    return day >= from && day <= to;
  };
  return mergeAgenda(
    loaded.sessions.filter((s) => inRange(s.startsAt)),
    loaded.squads.filter(({ squad }) => showsSquad(squad)).map(({ squad, items }) => ({ squad, items: items.filter((i) => inRange(i.startsAt)) })),
  );
});
const loadErrors = computed(() => shown.value?.errors ?? []);

// «Lo próximo»: los entrenamientos y partidos de la ventana de entrada, sea cual sea el tramo del calendario. Va lo último
// ya realizado (atenuado, como referencia) y lo que queda; con todas las plantillas juntas, cada cosa con su equipo.
const marks = computed(() => teamMarks(squads.value.map((s) => ({ teamId: s.teamId, name: s.teamName, shortName: s.teamShortName, crestUrl: s.teamCrestUrl }))));
const teamRef = (squad: SquadSummaryDto): AgendaTeamRef => ({
  teamId: squad.teamId,
  squadId: squad.id,
  name: squad.teamName,
  shortName: squad.teamShortName,
  crestUrl: squad.teamCrestUrl,
  mark: marks.value.get(squad.teamId) ?? null,
});
const tagged = computed(() => several.value && !chosen.value);
const next = computed<AgendaCalendarItem[]>(() => {
  const inWindow = (startsAt: string) => {
    const day = dayOf(startsAt);
    return day >= upcomingRange.from && day <= upcomingRange.to;
  };
  const list = (base.value?.squads ?? [])
    .filter(({ squad }) => showsSquad(squad))
    .flatMap(({ squad, items }) => items.filter((i) => inWindow(i.startsAt)).map((i): AgendaCalendarItem => (tagged.value ? { ...i, team: teamRef(squad) } : i)))
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime() || (a.kind === 'Match' ? 0 : 1) - (b.kind === 'Match' ? 0 : 1));
  return [...list.filter((i) => i.done).slice(-1), ...list.filter((i) => !i.done).slice(0, tagged.value ? 8 : 6)];
});

// La plantilla a la vista (la elegida o la única): su biblioteca, los jugadores a prueba y la asistencia.
const focusDesk = computed(() => desks.deskOf(chosen.value?.id));
const focusCanManage = computed(() => focusDesk.value.detail?.canManage ?? false);
const activeTrials = computed(() => focusDesk.value.trials.filter((t) => !t.promotedSquadPlayerId).length);
watch(chosen, (squad) => { if (squad) void desks.ensure(squad.id); }, { immediate: true });

// Ventanas: la sesión propia (nueva o la pulsada), qué preparar en un hueco, el entrenamiento nuevo de una plantilla, el
// entrenamiento abierto y, de la plantilla a la vista, su biblioteca y los de prueba.
const sessionOpen = ref(false);
const editing = ref<PlannedSessionDto | null>(null);
const proposedDate = ref<string | null>(null);
const proposedTime = ref<string | null>(null);
const chooserOpen = ref(false);
const chooserSquadsOnly = ref(false);
const trainingSquad = ref<SquadSummaryDto | null>(null);
const trainingOpen = ref(false);
const squadLibraryError = ref<string | null>(null);
// El entrenamiento abierto y su plantilla (que se queda al cerrarlo, para que la ventana salga con su animación).
const selectedTraining = ref<string | null>(null);
const selectedSquadId = ref<string | null>(null);
const libraryOpen = ref(false);
const trialsOpen = ref(false);

const sessionMounted = useLazyMount(sessionOpen);
const chooserMounted = useLazyMount(chooserOpen);
const trainingMounted = useLazyMount(trainingOpen);
const selectedMounted = useLazyMount(() => selectedTraining.value !== null);
const libraryMounted = useLazyMount(libraryOpen);
const trialsMounted = useLazyMount(trialsOpen);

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
// «Nuevo entrenamiento»: el de la plantilla a la vista; con todas juntas, se elige para cuál.
const newTrainingHint = computed(() =>
  chosen.value
    ? `Un entrenamiento de ${chosen.value.teamName}: sus jugadores lo ven en su agenda y reciben la citación, y pasas lista`
    : 'Un entrenamiento de una de tus plantillas: sus jugadores lo ven en su agenda y reciben la citación, y pasas lista',
);
function newTraining() {
  proposedDate.value = null;
  proposedTime.value = null;
  if (chosen.value) return void openSquadTraining(chosen.value);
  chooserSquadsOnly.value = true;
  chooserOpen.value = true;
}
// El entrenamiento de una plantilla se prepara con la biblioteca de esa plantilla.
async function openSquadTraining(squad: SquadSummaryDto) {
  chooserOpen.value = false;
  squadLibraryError.value = null;
  const desk = await desks.ensure(squad.id);
  if (!desk.loaded && desk.error) {
    squadLibraryError.value = `No se ha podido cargar la biblioteca de ${squad.teamName}: ${desk.error}. Puedes escribir los ejercicios sueltos.`;
  }
  trainingSquad.value = squad;
  trainingOpen.value = true;
}

function openSession(session: PlannedSessionDto) {
  editing.value = session;
  sessionOpen.value = true;
}
// El entrenamiento de una plantilla se abre aquí: sus ejercicios, la lista y, si se puede, cambiarlo.
function openTraining(squadId: string, sessionId: string) {
  selectedSquadId.value = squadId;
  selectedTraining.value = sessionId;
  void desks.ensure(squadId);
}
function closeTraining() {
  selectedTraining.value = null;
  if (route.query.sesion) void router.replace({ query: { ...route.query, sesion: undefined } });
}
// `?sesion=` (un aviso de la campanita, la tarjeta de la plantilla o la dirección de la antigua pestaña): la plantilla
// viene en `?plantilla=` o, con una sola, es esa; si no, se busca el entrenamiento en lo ya cargado.
function squadOfTraining(sessionId: string) {
  const id = chosen.value?.id ?? queryText(route.query.plantilla);
  if (id && squads.value.some((s) => s.id === id)) return id;
  return base.value?.squads.find(({ items }) => items.some((i) => i.training?.id === sessionId))?.squad.id ?? null;
}
watch(
  [() => route.query.sesion, base],
  ([sesion]) => {
    const sessionId = queryText(sesion);
    if (!sessionId || selectedTraining.value === sessionId) return;
    const squadId = squadOfTraining(sessionId);
    if (squadId) openTraining(squadId, sessionId);
  },
  { immediate: true },
);
// El partido se abre en su página: antes de jugarse, en la convocatoria.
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
// Le han hecho ficha a uno de prueba: la plantilla tiene un jugador más (fotos, lista) y la lista de prueba cambia.
async function onPromoted(squadId: string) {
  await Promise.all([desks.reloadDetail(squadId), desks.reloadTrials(squadId)]);
  refresh();
}
const calendarSelected = computed(() => selectedTraining.value ?? (sessionOpen.value ? editing.value?.id ?? null : null));
const onCalendarTraining = (squad: SquadSummaryDto, training: TrainingSummaryDto) => openTraining(squad.id, training.id);
const onListTraining = (session: TrainingSummaryDto) => openTraining(session.squadId, session.id);
// Lo que cambia la ventana del entrenamiento abierto o las de la plantilla a la vista, en la plantilla que es.
function onSelectedTrialsChanged() {
  if (selectedSquadId.value) void desks.reloadTrials(selectedSquadId.value);
}
function onSelectedPromoted() {
  if (selectedSquadId.value) void onPromoted(selectedSquadId.value);
}
function onLibraryChanged(exercises: ExerciseDto[]) {
  if (chosen.value) desks.setLibrary(chosen.value.id, exercises);
}
function onTrialsChanged() {
  if (chosen.value) void desks.reloadTrials(chosen.value.id);
}
function onTrialsPromoted() {
  if (chosen.value) void onPromoted(chosen.value.id);
}
</script>

<template>
  <OwnToolsLocked v-if="license.locked.value" :individual="license.individual.value" what="Tu agenda" />
  <Spinner v-else-if="loading && !data" />
  <Alert v-else-if="error" kind="error">{{ error }}</Alert>

  <template v-else-if="data">
    <!-- Con varias plantillas: todas juntas o una, con lo suyo (biblioteca, a prueba y asistencia). -->
    <section v-if="several" class="card mb-4 space-y-2">
      <ChoiceToggle :model-value="chosen?.id ?? ''" :options="squadOptions" label="Plantilla" @update:model-value="choose" />
      <p v-if="!chosen" class="text-xs text-slate-500">Elige una plantilla para ver también su asistencia a los entrenamientos, su biblioteca de ejercicios y los jugadores a prueba.</p>
    </section>

    <div class="mb-4 flex flex-wrap items-center justify-end gap-2">
      <template v-if="chosen">
        <button type="button" class="btn-secondary" :title="`Los ejercicios de ${chosen.teamName}, los que usa su cuerpo técnico al preparar sus entrenamientos`" @click="libraryOpen = true">
          <Icon icon="list-ol" class="mr-1.5 h-3.5 w-3.5" />Biblioteca de la plantilla
        </button>
        <button v-if="focusCanManage" type="button" class="btn-secondary" title="Los que vienen a entrenar sin ficha" @click="trialsOpen = true">
          <Icon icon="user" class="mr-1.5 h-3.5 w-3.5" />A prueba
          <Badge v-if="activeTrials" tone="amber">{{ activeTrials }}</Badge>
        </button>
      </template>
      <!-- Dos cosas distintas: la sesión propia es solo del técnico (sin jugadores) y el entrenamiento, de la plantilla.
           Con plantilla, el principal es el entrenamiento; sin ella, la sesión propia es lo único que hay. Van juntos, con
           el «i» que los explica, para que al partir línea no se separen. -->
      <div class="flex flex-wrap items-center justify-end gap-2">
        <InfoTip v-if="squads.length" label="Sesión propia o entrenamiento">
          <p><strong>Nueva sesión propia</strong>: solo para ti, en tu agenda. Con tus ejercicios, sin jugadores ni citación.</p>
          <p class="mt-2"><strong>Nuevo entrenamiento</strong>: el de la plantilla. Sus jugadores lo ven en su agenda y reciben la citación, avisan si van a faltar y pasas lista.</p>
        </InfoTip>
        <button type="button" :class="squads.length ? 'btn-secondary' : 'btn-primary'" title="Solo para ti, en tu agenda: con tus ejercicios, sin jugadores ni citación" @click="openOwn">
          <Icon icon="pen" class="mr-1.5 h-3.5 w-3.5" />Nueva sesión propia
        </button>
        <button v-if="squads.length" type="button" class="btn-primary" :title="newTrainingHint" @click="newTraining">
          <Icon icon="people-group" class="mr-1.5 h-3.5 w-3.5" />Nuevo entrenamiento
        </button>
      </div>
    </div>

    <Alert v-for="message in loadErrors" :key="message" kind="warning" class="mb-4">{{ message }}</Alert>
    <Alert v-if="squadLibraryError" kind="warning" class="mb-4">{{ squadLibraryError }}</Alert>
    <Alert v-if="chosen && focusDesk.error" kind="warning" class="mb-4">No se ha podido cargar todo lo de {{ chosen.teamName }}: {{ focusDesk.error }}</Alert>

    <!-- min-w-0 en las dos columnas: sin él, la columna se ensancha hasta lo que piden las pestañas del calendario, que así
         nunca pasan al menú y sacan la página de la pantalla en un móvil estrecho. -->
    <div class="grid gap-6" :class="squads.length ? 'xl:grid-cols-[1fr_20rem]' : ''">
      <div class="card min-w-0" :class="refreshing ? 'is-refreshing' : ''">
        <AgendaCalendar
          :entries="entries"
          :with-squads="squads.length > 0"
          :multi-squad="tagged"
          :squads="squads"
          :selected-id="calendarSelected"
          @range="onRange"
          @session="openSession"
          @training="onCalendarTraining"
          @match="openMatch"
          @plan="planAt"
        />
        <p class="mt-1 text-xs text-slate-500">
          <template v-if="squads.length">Pulsa un hueco para preparar ahí una sesión tuya o un entrenamiento, un entrenamiento para preparar sus ejercicios y pasar lista, o un partido para preparar su convocatoria.</template>
          <template v-else>Pulsa un hueco para planificar ahí una sesión, o una sesión para cambiarla. Cuando entres en un club, aquí verás también los partidos y los entrenamientos de tu plantilla.</template>
        </p>
      </div>

      <aside v-if="squads.length" class="min-w-0">
        <h3 class="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Lo próximo</h3>
        <p class="mb-2 text-xs text-slate-500">
          {{ tagged ? 'Entrenamientos y partidos de todas tus plantillas' : 'Entrenamientos y partidos' }} por orden, con lo último ya realizado delante.
        </p>
        <p v-if="!base && pending.base" class="text-sm text-slate-500">Cargando…</p>
        <p v-else-if="next.length === 0" class="text-sm text-slate-500">Nada en las próximas semanas.</p>
        <AgendaList v-else :items="next" :squad-id="chosen?.id ?? ''" :team-id="chosen?.teamId ?? ''" can-manage @training="onListTraining" />
      </aside>
    </div>

    <template v-if="chosen && focusDesk.detail?.canSupervise !== false">
      <p v-if="several" class="eyebrow mt-8 mb-2">{{ chosen.teamName }}</p>
      <TrainingAttendancePanel
        :key="chosen.id"
        :class="several ? '' : 'mt-6'"
        :squad-id="chosen.id"
        :photos="focusDesk.photos"
        :positions="focusDesk.positions"
        :reload-key="attendanceKey"
      />
    </template>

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
      :library="desks.deskOf(trainingSquad.id).library"
      :catalog="catalog"
      @close="trainingOpen = false"
      @created="onTrainingCreated"
    />
    <TrainingSessionModal
      v-if="selectedMounted && selectedSquadId"
      :open="selectedTraining !== null"
      :squad-id="selectedSquadId"
      :session-id="selectedTraining"
      :library="desks.deskOf(selectedSquadId).library"
      :catalog="catalog"
      :photos="desks.deskOf(selectedSquadId).photos"
      :positions="desks.deskOf(selectedSquadId).positions"
      :trial-players="desks.deskOf(selectedSquadId).trials"
      @close="closeTraining"
      @changed="refresh"
      @trials-changed="onSelectedTrialsChanged"
      @promoted="onSelectedPromoted"
    />
    <ExerciseLibraryModal
      v-if="libraryMounted && chosen"
      :open="libraryOpen"
      :squad-id="chosen.id"
      :exercises="focusDesk.library"
      :exercise-types="catalog?.exerciseTypes ?? []"
      :readonly="!focusCanManage"
      @close="libraryOpen = false"
      @changed="onLibraryChanged"
    />
    <TrialPlayersModal
      v-if="trialsMounted && chosen"
      :open="trialsOpen"
      :squad-id="chosen.id"
      :trial-players="focusDesk.trials"
      :readonly="!focusCanManage"
      @close="trialsOpen = false"
      @changed="onTrialsChanged"
      @promoted="onTrialsPromoted"
    />
  </template>
</template>
