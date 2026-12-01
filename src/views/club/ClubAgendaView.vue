<script setup lang="ts">
import { computed, defineAsyncComponent, h, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import { ApiError, errorMessage } from '@/api/http';
import AgendaList from '@/components/trainings/AgendaList.vue';
import { useSquadDesks } from '@/components/trainings/squadDesks';
import { clubCrest, teamMarks } from '@/components/trainings/teamMarks';
import Alert from '@/components/ui/Alert.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import { useAsync } from '@/composables/useAsync';
import { useLazyMount } from '@/composables/useLazyMount';
import { useAuthStore } from '@/stores/auth';
import type { MatchDto, TrainingSummaryDto } from '@/types/api';
import type { AgendaCalendarItem, AgendaTeamRef, ClubAgendaDto, ClubAgendaTeamDto } from '@/types/clubAgenda';
import { toDateKey } from '@/utils/format';

// El calendario (FullCalendar) va en su propio trozo, con un hueco del alto del mes mientras llega; la asistencia solo
// sale con un equipo a la vista, y las ventanas, la primera vez que se abren.
const TrainingCalendar = defineAsyncComponent({
  loader: () => import('@/components/trainings/TrainingCalendar.vue'),
  loadingComponent: { render: () => h('div', { class: 'skeleton h-96 rounded-xl sm:h-[39.5rem]', role: 'status', 'aria-label': 'Cargando el calendario…' }) },
  delay: 0,
});
const TrainingAttendancePanel = defineAsyncComponent(() => import('@/components/trainings/attendance/TrainingAttendancePanel.vue'));
const TrainingSessionModal = defineAsyncComponent(() => import('@/components/trainings/TrainingSessionModal.vue'));
const ExerciseLibraryModal = defineAsyncComponent(() => import('@/components/trainings/ExerciseLibraryModal.vue'));

/**
 * La agenda de todo el club, la única que tiene: los entrenamientos y partidos de las plantillas de todos sus equipos en
 * un solo calendario, cada uno con el escudo de su equipo. La prepara el cuerpo técnico de cada equipo; el club la
 * consulta con lo que antes tenía la pestaña «Agenda» de cada plantilla: el entrenamiento se abre aquí mismo (sus
 * ejercicios y la lista) y, con un equipo elegido (`?plantilla=`, o el único), su biblioteca de ejercicios y la asistencia.
 * El partido se abre en su convocatoria. `?sesion=` abre un entrenamiento: así llegan los avisos y las direcciones de la
 * antigua pestaña.
 */
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const desks = useSquadDesks();

// Sin la licencia del club vigente no se ve (nada se borra): en vez del error, el camino a renovarla.
const LICENSE_REQUIRED = 'club_agenda.license_required';
const needsLicense = ref(false);
function noteLicense(e: unknown) {
  if (e instanceof ApiError && e.code === LICENSE_REQUIRED) needsLicense.value = true;
}

function shiftDays(days: number, from = new Date()) {
  const date = new Date(from);
  date.setDate(date.getDate() + days);
  return date;
}

// «Lo próximo»: de ayer a cinco semanas vista, sea cual sea el tramo del calendario.
const upcoming = useAsync(
  async () => {
    try {
      return await api.clubAgenda.get(toDateKey(shiftDays(-1)), toDateKey(shiftDays(35)));
    } catch (e) {
      noteLicense(e);
      throw e;
    }
  },
  { immediate: auth.isClub, redirectOnError: false },
);
// Los tipos de entrenamiento y de ejercicio, para las ventanas.
const catalog = useAsync(() => api.trainings.catalog(), { immediate: auth.isClub, redirectOnError: false });

// El tramo que enseña el calendario: se pide cada vez que cambia, y una respuesta vieja no pisa a la nueva.
const shown = ref<ClubAgendaDto | null>(null);
const calendarLoading = ref(false);
const calendarError = ref<string | null>(null);
let latest = 0;
let lastRange: { from: string; to: string } | null = null;
async function onRange(range: { from: string; to: string }) {
  if (!auth.isClub) return;
  lastRange = range;
  const call = ++latest;
  calendarLoading.value = true;
  try {
    const data = await api.clubAgenda.get(range.from, range.to);
    if (call !== latest) return;
    shown.value = data;
    calendarError.value = null;
  } catch (e) {
    if (call !== latest) return;
    noteLicense(e);
    calendarError.value = errorMessage(e);
  } finally {
    if (call === latest) calendarLoading.value = false;
  }
}

// El equipo elegido, por su plantilla (`?plantilla=`): con uno solo, siempre ese; con varios, ninguno es verlos todos. El
// filtro es en el navegador: la agenda ya viene con todos.
const queryText = (value: unknown) => (typeof value === 'string' && value ? value : null);
const teams = computed(() => shown.value?.teams ?? upcoming.data.value?.teams ?? []);
const withSquad = computed(() => teams.value.filter((t) => t.squadId));
const withoutSquad = computed(() => teams.value.filter((t) => !t.squadId));
const chosen = computed<ClubAgendaTeamDto | null>(() => {
  if (withSquad.value.length === 1) return withSquad.value[0]!;
  const id = queryText(route.query.plantilla);
  return withSquad.value.find((t) => t.squadId === id) ?? null;
});
const teamOptions = computed(() => [
  { value: '', label: 'Todos', title: 'Los eventos de todos los equipos del club' },
  ...withSquad.value.map((t) => ({ value: t.squadId!, label: t.teamName })),
]);
function choose(squadId: string) {
  void router.replace({ query: { ...route.query, plantilla: squadId || undefined } });
}

// Cada equipo sale en el calendario con su escudo (el del club si no tiene) y, si comparte abreviatura y escudo con otro
// del club, como el primer equipo y su filial, con la letra que lo distingue al lado («B»).
const markable = computed(() => teams.value.map((t) => ({ teamId: t.teamId, name: t.teamName, shortName: t.teamShortName, crestUrl: t.crestUrl })));
const marks = computed(() => teamMarks(markable.value));
const crestOfClub = computed(() => clubCrest(markable.value));
const anyMark = computed(() => teams.value.some((t) => t.squadId && marks.value.get(t.teamId)));

function teamRef(t: ClubAgendaTeamDto): AgendaTeamRef {
  return {
    teamId: t.teamId,
    squadId: t.squadId!,
    name: t.teamName,
    shortName: t.teamShortName,
    crestUrl: t.crestUrl ?? crestOfClub.value,
    mark: marks.value.get(t.teamId) ?? null,
  };
}

function toItems(agenda: ClubAgendaDto | null): AgendaCalendarItem[] {
  if (!agenda) return [];
  const refs = new Map<string, AgendaTeamRef>(agenda.teams.filter((t) => t.squadId).map((t) => [t.teamId, teamRef(t)]));
  const squadId = chosen.value?.squadId;
  return agenda.items
    .filter((i) => !squadId || i.squadId === squadId)
    .map((i) => ({ ...i.event, team: refs.get(i.teamId) ?? { teamId: i.teamId, squadId: i.squadId, name: '', shortName: '', crestUrl: crestOfClub.value, mark: null } }));
}

const calendarItems = computed(() => toItems(shown.value));
// Lo último ya realizado (como referencia) y lo que queda.
const next = computed(() => {
  const list = toItems(upcoming.data.value);
  return [...list.filter((i) => i.done).slice(-1), ...list.filter((i) => !i.done).slice(0, 8)];
});

const error = computed(() => (needsLicense.value ? null : calendarError.value ?? upcoming.error.value));
const licenseMessage = computed(() => calendarError.value ?? upcoming.error.value);

// El equipo a la vista (el elegido o el único): su plantilla (fotos y puestos para la lista), su biblioteca y la
// asistencia.
const focusDesk = computed(() => desks.deskOf(chosen.value?.squadId));
watch(() => chosen.value?.squadId, (squadId) => { if (squadId) void desks.ensure(squadId); }, { immediate: true });
const libraryOpen = ref(false);
const libraryMounted = useLazyMount(libraryOpen);

// El entrenamiento abierto y su plantilla (que se queda al cerrarlo, para que la ventana salga con su animación).
const selectedTraining = ref<string | null>(null);
const selectedSquadId = ref<string | null>(null);
const selectedMounted = useLazyMount(() => selectedTraining.value !== null);
function openTrainingIn(squadId: string, sessionId: string) {
  selectedSquadId.value = squadId;
  selectedTraining.value = sessionId;
  void desks.ensure(squadId);
}
const openTraining = (session: TrainingSummaryDto) => openTrainingIn(session.squadId, session.id);
function closeTraining() {
  selectedTraining.value = null;
  if (route.query.sesion) void router.replace({ query: { ...route.query, sesion: undefined } });
}
// `?sesion=` (un aviso de la campanita, la tarjeta de la plantilla o la dirección de la antigua pestaña): la plantilla
// viene en `?plantilla=` o es la del único equipo; si no, se busca el entrenamiento en lo ya cargado.
function squadOfTraining(sessionId: string) {
  const id = chosen.value?.squadId ?? queryText(route.query.plantilla);
  if (id && withSquad.value.some((t) => t.squadId === id)) return id;
  const loaded = [...(upcoming.data.value?.items ?? []), ...(shown.value?.items ?? [])];
  return loaded.find((i) => i.event.training?.id === sessionId)?.squadId ?? null;
}
watch(
  [() => route.query.sesion, teams],
  ([sesion]) => {
    const sessionId = queryText(sesion);
    if (!sessionId || selectedTraining.value === sessionId) return;
    const squadId = squadOfTraining(sessionId);
    if (squadId) openTrainingIn(squadId, sessionId);
  },
  { immediate: true },
);

// Tras un cambio en el entrenamiento abierto, lo de la agenda y la asistencia, al día.
const attendanceKey = ref(0);
function refresh() {
  void upcoming.run();
  if (lastRange) void onRange(lastRange);
  attendanceKey.value++;
}

// El partido, en su convocatoria.
function openMatch(match: MatchDto, item: AgendaCalendarItem) {
  if (!item.team) return;
  void router.push({ name: 'sheet', params: { squadId: item.team.squadId, matchId: match.id }, query: { tab: 'convocatoria' } });
}
</script>

<template>
  <div>
    <PageHeader
      title="Agenda del club"
      subtitle="Los entrenamientos y partidos de todos tus equipos en un solo calendario. Los prepara el cuerpo técnico de cada equipo; tú los consultas."
    />

    <Alert v-if="!auth.isClub" kind="warning">
      La agenda de todo el club es de la cuenta del club.
      <template v-if="auth.isCoach"> La de tus plantillas está en tu <RouterLink :to="{ name: 'agenda' }" class="font-medium underline">Agenda</RouterLink>.</template>
    </Alert>

    <template v-else>
      <Alert v-if="needsLicense" kind="warning" class="mb-4">
        {{ licenseMessage }}
        <RouterLink :to="{ name: 'licenses' }" class="mt-2 block font-medium underline">Renovar la licencia del club</RouterLink>
      </Alert>
      <template v-else>
        <Alert v-if="error" kind="error" class="mb-4">{{ error }}</Alert>

        <section v-if="teamOptions.length > 2" class="card mb-4 space-y-2">
          <ChoiceToggle :model-value="chosen?.squadId ?? ''" :options="teamOptions" label="Equipo" @update:model-value="choose" />
          <p v-if="!chosen" class="text-xs text-slate-500">Elige un equipo para ver también su asistencia a los entrenamientos y su biblioteca de ejercicios.</p>
          <p v-if="withoutSquad.length" class="text-xs text-slate-500">
            Sin plantilla abierta esta temporada (sin agenda): {{ withoutSquad.map((t) => t.teamName).join(', ') }}.
          </p>
        </section>
        <Alert v-else-if="withoutSquad.length" kind="info" class="mb-4">
          Sin plantilla abierta esta temporada (sin agenda): {{ withoutSquad.map((t) => t.teamName).join(', ') }}.
        </Alert>

        <div v-if="chosen" class="mb-4 flex flex-wrap items-center justify-end gap-2">
          <button type="button" class="btn-secondary" :title="`Los ejercicios de ${chosen.teamName}, los que usa su cuerpo técnico al preparar sus entrenamientos`" @click="libraryOpen = true">
            <Icon icon="list-ol" class="mr-1.5 h-3.5 w-3.5" />Biblioteca de la plantilla
          </button>
        </div>
        <Alert v-if="chosen && focusDesk.error" kind="warning" class="mb-4">No se ha podido cargar todo lo de {{ chosen.teamName }}: {{ focusDesk.error }}</Alert>

        <!-- min-w-0 en las dos columnas: sin él, las pestañas del calendario ensanchan la columna en un móvil estrecho. -->
        <div class="grid gap-6 xl:grid-cols-[1fr_20rem]">
          <div class="min-w-0" :class="calendarLoading ? 'is-refreshing' : ''">
            <TrainingCalendar :items="calendarItems" :selected-id="selectedTraining" @select="openTraining" @match="openMatch" @range="onRange" />
            <p class="mt-1 text-xs text-slate-500">
              Cada evento lleva el escudo de su equipo<template v-if="anyMark"> (el filial, con su letra al lado)</template>. Pulsa un entrenamiento para ver sus ejercicios y la lista, o un partido para ver su convocatoria.
            </p>
          </div>

          <aside class="min-w-0">
            <h3 class="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Lo próximo</h3>
            <p class="mb-2 text-xs text-slate-500">{{ chosen && withSquad.length > 1 ? `De ${chosen.teamName}` : 'De todos los equipos' }}, por orden, con lo último ya realizado delante.</p>
            <p v-if="upcoming.loading.value && !upcoming.data.value" class="text-sm text-slate-500">Cargando…</p>
            <p v-else-if="next.length === 0" class="text-sm text-slate-500">Nada en las próximas semanas.</p>
            <AgendaList v-else :items="next" can-manage readonly @training="openTraining" />
          </aside>
        </div>

        <template v-if="chosen && focusDesk.detail?.canSupervise !== false">
          <p v-if="withSquad.length > 1" class="eyebrow mt-8 mb-2">{{ chosen.teamName }}</p>
          <TrainingAttendancePanel
            :key="chosen.squadId!"
            :class="withSquad.length > 1 ? '' : 'mt-6'"
            :squad-id="chosen.squadId!"
            :photos="focusDesk.photos"
            :positions="focusDesk.positions"
            :reload-key="attendanceKey"
          />
        </template>

        <TrainingSessionModal
          v-if="selectedMounted && selectedSquadId"
          :open="selectedTraining !== null"
          :squad-id="selectedSquadId"
          :session-id="selectedTraining"
          :library="desks.deskOf(selectedSquadId).library"
          :catalog="catalog.data.value"
          :photos="desks.deskOf(selectedSquadId).photos"
          :positions="desks.deskOf(selectedSquadId).positions"
          :trial-players="desks.deskOf(selectedSquadId).trials"
          @close="closeTraining"
          @changed="refresh"
        />
        <ExerciseLibraryModal
          v-if="libraryMounted && chosen"
          :open="libraryOpen"
          :squad-id="chosen.squadId!"
          :exercises="focusDesk.library"
          :exercise-types="catalog.data.value?.exerciseTypes ?? []"
          readonly
          @close="libraryOpen = false"
        />
      </template>
    </template>
  </div>
</template>
