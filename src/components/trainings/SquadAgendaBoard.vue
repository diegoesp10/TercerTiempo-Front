<script setup lang="ts">
import { computed, defineAsyncComponent, h, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import AgendaList from '@/components/trainings/AgendaList.vue';
import { useSquadDesks } from '@/components/trainings/squadDesks';
import Alert from '@/components/ui/Alert.vue';
import { useAsync } from '@/composables/useAsync';
import { useLazyMount } from '@/composables/useLazyMount';
import type { MatchDto, SquadAgendaItemDto, TrainingSummaryDto } from '@/types/api';
import { toDateKey } from '@/utils/format';

// El calendario (FullCalendar) va en su propio trozo, con un hueco del alto del mes mientras llega; las ventanas, la
// primera vez que se abren.
const TrainingCalendar = defineAsyncComponent({
  loader: () => import('@/components/trainings/TrainingCalendar.vue'),
  loadingComponent: { render: () => h('div', { class: 'skeleton h-96 rounded-xl sm:h-[39.5rem]', role: 'status', 'aria-label': 'Cargando el calendario…' }) },
  delay: 0,
});
const TrainingSessionModal = defineAsyncComponent(() => import('@/components/trainings/TrainingSessionModal.vue'));
const ExerciseLibraryModal = defineAsyncComponent(() => import('@/components/trainings/ExerciseLibraryModal.vue'));

/**
 * La agenda de una sola plantilla para quien la consulta sin prepararla: el jugador, en la suya, y el administrador, en
 * la página a la que lleva el botón «Agenda» de la cabecera de la plantilla. Es lo que tenía la
 * antigua pestaña «Agenda» de la plantilla: el calendario con sus entrenamientos y partidos, «Lo próximo» al lado, el
 * entrenamiento abierto aquí mismo (sus ejercicios y, el jugador, el aviso de que falta; también con `?sesion=`, como
 * llegan los avisos), el partido en su convocatoria y la biblioteca de ejercicios de la plantilla, en solo lectura. Para
 * otra plantilla, el padre la vuelve a montar (`:key`).
 */
const props = defineProps<{
  squadId: string;
  /** Equipo de la plantilla, para saber quién es el rival. */
  teamId: string;
  /** Qué hace cada pulsación, debajo del calendario. */
  hint: string;
}>();

const route = useRoute();
const router = useRouter();

// La plantilla (fotos y puestos de la lista) y su biblioteca.
const desks = useSquadDesks();
const desk = computed(() => desks.deskOf(props.squadId));
void desks.ensure(props.squadId);

// Al entrar se pide de una vez una ventana que cubre el mes del calendario (sea cual sea la vista, la de hoy cabe en él)
// y «Lo próximo» (de dos semanas atrás a cinco por delante): mientras el calendario se mueva dentro de ella, se filtra lo
// que ya hay; fuera, se pide el tramo que enseña.
function shiftDays(days: number, from = new Date()) {
  const date = new Date(from);
  date.setDate(date.getDate() + days);
  return date;
}
function agendaWindow() {
  const today = new Date();
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  // El mes del calendario: seis semanas desde el lunes de la semana del día 1.
  const gridStart = shiftDays(-((first.getDay() + 6) % 7), first);
  const gridEnd = shiftDays(41, gridStart);
  const upcomingFrom = shiftDays(-14, today);
  const upcomingTo = shiftDays(35, today);
  return {
    from: toDateKey(gridStart < upcomingFrom ? gridStart : upcomingFrom),
    to: toDateKey(gridEnd > upcomingTo ? gridEnd : upcomingTo),
    upcomingFrom: toDateKey(upcomingFrom),
    upcomingTo: toDateKey(upcomingTo),
  };
}
const agendaRange = agendaWindow();
type DayRange = { from: string; to: string };
const inWindow = (r: DayRange) => r.from >= agendaRange.from && r.to <= agendaRange.to;
const within = (items: SquadAgendaItemDto[], from: string, to: string) =>
  items.filter((item) => {
    const day = toDateKey(new Date(item.startsAt));
    return day >= from && day <= to;
  });

const windowAgenda = useAsync(() => api.trainings.agenda(props.squadId, agendaRange.from, agendaRange.to), { redirectOnError: false });

const range = ref<DayRange | null>(null);
const outside = useAsync(
  () => (range.value && !inWindow(range.value) ? api.trainings.agenda(props.squadId, range.value.from, range.value.to) : Promise.resolve([])),
  { immediate: false, redirectOnError: false },
);
function onRange(next: DayRange) {
  if (range.value?.from === next.from && range.value?.to === next.to) return;
  range.value = next;
  if (!inWindow(next)) void outside.run();
}
const calendarItems = computed(() => {
  if (!range.value) return [];
  return inWindow(range.value) ? within(windowAgenda.data.value ?? [], range.value.from, range.value.to) : outside.data.value ?? [];
});
const calendarLoading = computed(() => (range.value && !inWindow(range.value) ? outside.loading.value : windowAgenda.loading.value));
const agendaError = computed(() => windowAgenda.error.value ?? outside.error.value);

// Los tipos de entrenamiento y de ejercicio, para las ventanas.
const catalog = useAsync(() => api.trainings.catalog(), { redirectOnError: false });

// «Lo próximo»: lo último ya realizado (atenuado, como referencia) y lo que queda, sea cual sea el mes a la vista.
const next = computed(() => {
  const list = within(windowAgenda.data.value ?? [], agendaRange.upcomingFrom, agendaRange.upcomingTo);
  return [...list.filter((i) => i.done).slice(-1), ...list.filter((i) => !i.done).slice(0, 6)];
});

// El entrenamiento abierto: el pulsado o el de `?sesion=`.
const queryId = (value: unknown) => (typeof value === 'string' && value ? value : null);
const selectedId = ref<string | null>(queryId(route.query.sesion));
watch(() => route.query.sesion, (id) => {
  const sessionId = queryId(id);
  if (sessionId) selectedId.value = sessionId;
});
const sessionMounted = useLazyMount(() => selectedId.value !== null);
function openSession(session: TrainingSummaryDto) {
  selectedId.value = session.id;
}
function closeSession() {
  selectedId.value = null;
  if (route.query.sesion) void router.replace({ query: { ...route.query, sesion: undefined } });
}
// Tras avisar de una falta (o de que al final sí va), el calendario y «Lo próximo», al día.
function refresh() {
  void windowAgenda.run();
  if (range.value && !inWindow(range.value)) void outside.run();
}

// El partido, en su convocatoria (una pestaña de su página).
function openMatch(match: MatchDto) {
  void router.push({ name: 'sheet', params: { squadId: props.squadId, matchId: match.id }, query: { tab: 'convocatoria' } });
}

const libraryOpen = ref(false);
const libraryMounted = useLazyMount(libraryOpen);
</script>

<template>
  <div>
    <Alert v-if="agendaError" kind="error" class="mb-4">{{ agendaError }}</Alert>
    <Alert v-if="desk.error" kind="warning" class="mb-4">No se ha podido cargar todo lo de la plantilla: {{ desk.error }}</Alert>

    <div class="mb-4 flex flex-wrap items-center justify-end gap-2">
      <button type="button" class="btn-secondary" title="Los ejercicios de la plantilla, los que usa su cuerpo técnico al preparar los entrenamientos" @click="libraryOpen = true">
        <Icon icon="list-ol" class="mr-1.5 h-3.5 w-3.5" />Biblioteca de la plantilla
      </button>
    </div>

    <!-- min-w-0 en las dos columnas: sin él, las pestañas del calendario ensanchan la columna en un móvil estrecho. -->
    <div class="grid gap-6 xl:grid-cols-[1fr_20rem]">
      <div class="min-w-0" :class="calendarLoading ? 'is-refreshing' : ''">
        <TrainingCalendar :items="calendarItems" :team-id="teamId" :selected-id="selectedId" @select="openSession" @match="openMatch" @range="onRange" />
        <p class="mt-1 text-xs text-slate-500">{{ hint }}</p>
      </div>

      <aside class="min-w-0">
        <h3 class="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Lo próximo</h3>
        <p class="mb-2 text-xs text-slate-500">Entrenamientos y partidos por orden, con lo último ya realizado delante.</p>
        <p v-if="windowAgenda.loading.value && !windowAgenda.data.value" class="text-sm text-slate-500">Cargando…</p>
        <p v-else-if="next.length === 0" class="text-sm text-slate-500">Nada en las próximas semanas.</p>
        <AgendaList v-else :items="next" :squad-id="squadId" :team-id="teamId" readonly @training="openSession" />
      </aside>
    </div>

    <TrainingSessionModal
      v-if="sessionMounted"
      :open="selectedId !== null"
      :squad-id="squadId"
      :session-id="selectedId"
      :library="desk.library"
      :catalog="catalog.data.value"
      :photos="desk.photos"
      :positions="desk.positions"
      :trial-players="desk.trials"
      @close="closeSession"
      @changed="refresh"
    />
    <ExerciseLibraryModal
      v-if="libraryMounted"
      :open="libraryOpen"
      :squad-id="squadId"
      :exercises="desk.library"
      :exercise-types="catalog.data.value?.exerciseTypes ?? []"
      readonly
      @close="libraryOpen = false"
    />
  </div>
</template>
