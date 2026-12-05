<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { useElementSize } from '@vueuse/core';
import FullCalendar, { type CalendarOptions, type DateClickInfo, type DatesSetInfo, type EventClickInfo, type EventInput } from '@fullcalendar/vue3';
import dayGridPlugin from '@fullcalendar/vue3/daygrid';
import interactionPlugin from '@fullcalendar/vue3/interaction';
import listPlugin from '@fullcalendar/vue3/list';
import esLocale from '@fullcalendar/vue3/locales/es';
import breezyTheme from '@fullcalendar/vue3/themes/breezy';
import timeGridPlugin from '@fullcalendar/vue3/timegrid';
import '@fullcalendar/vue3/skeleton.css';
import '@fullcalendar/vue3/themes/breezy/theme.css';
import '@/components/trainings/calendar-theme.css';
import MatchResultPill from '@/components/matches/MatchResultPill.vue';
import { outcomeFor, outcomeLabels, resultStyle, resultText, scoreOf } from '@/components/matches/matchResult';
import { type AgendaEntry, entryDone, entryEnd, entryKey, entryMinutes, entryStart } from '@/components/personal/agenda';
import SheetOpenBadge from '@/components/sheet/SheetOpenBadge.vue';
import { sheetOpenHint, sheetOpenLabel, sheetOpenShortLabel } from '@/components/sheet/sheetOpen';
import TeamName from '@/components/teams/TeamName.vue';
import CalendarTeamMark from '@/components/trainings/CalendarTeamMark.vue';
import { callUpClosed, callUpDueLabel } from '@/components/trainings/callUpState';
import { teamMarks } from '@/components/trainings/teamMarks';
import { trainingKindStyle } from '@/components/trainings/trainingKinds';
import { unavailableOf, unavailableSummary } from '@/components/trainings/unavailable';
import Badge from '@/components/ui/Badge.vue';
import ResponsiveTabs from '@/components/ui/ResponsiveTabs.vue';
import type { MatchDto, PlannedSessionDto, SquadSummaryDto, TrainingSummaryDto } from '@/types/api';
import { opponentOf } from '@/utils/crests';
import { formatDurationMinutes, formatTime, toDateKey } from '@/utils/format';

/**
 * Calendario de la Agenda del técnico (FullCalendar con el tema de TrainingCalendar, el de la agenda del club), en Mes, Semana, Día y
 * Lista. Junta tres cosas que se distinguen de un vistazo:
 * - los partidos de sus plantillas, rellenos y con balón (los jugados, del color de su resultado, como en la plantilla);
 * - los entrenamientos de sus plantillas, con el fondo del color de su tipo;
 * - sus sesiones propias (sin jugadores), en blanco con la franja del color de su tipo y un lápiz.
 * Lo ya pasado se atenúa. El padre carga lo de los días que se ven (`range`) y decide qué pasa al pulsar cada cosa o un
 * hueco. Los escudos van sin el círculo de fondo, como en TrainingCalendar.
 */
const props = withDefaults(
  defineProps<{
    entries: AgendaEntry[];
    /** Tiene alguna plantilla: la leyenda explica también los partidos y los entrenamientos. */
    withSquads?: boolean;
    /** Más de una plantilla: cada partido y entrenamiento lleva el escudo de su equipo. */
    multiSquad?: boolean;
    /** Todas sus plantillas, para que la letra del filial («B») no dependa de lo que cae en los días que se ven; sin
     * ellas, las de lo que se ve. */
    squads?: SquadSummaryDto[];
    selectedId?: string | null;
  }>(),
  { withSquads: false, multiSquad: false, squads: () => [], selectedId: null },
);
const emit = defineEmits<{
  session: [session: PlannedSessionDto];
  training: [squad: SquadSummaryDto, training: TrainingSummaryDto];
  match: [squad: SquadSummaryDto, match: MatchDto];
  /** Día pulsado y, en las vistas por horas, la hora del hueco. */
  plan: [dateKey: string, time: string | null];
  /** Días que se ven (de `from` a `to`, ambos incluidos). */
  range: [range: { from: string; to: string }];
}>();

type ViewKey = 'dayGridMonth' | 'timeGridWeek' | 'timeGridDay' | 'listWeek';
const views: { key: ViewKey; label: string; icon: string; hint: string }[] = [
  { key: 'dayGridMonth', label: 'Mes', icon: 'calendar-days', hint: 'El mes entero de un vistazo' },
  { key: 'timeGridWeek', label: 'Semana', icon: 'calendar-week', hint: 'La semana por horas' },
  { key: 'timeGridDay', label: 'Día', icon: 'calendar-day', hint: 'Un día por horas, con todo el detalle' },
  { key: 'listWeek', label: 'Lista', icon: 'table-list', hint: 'La semana en lista' },
];

// La misma vista que TrainingCalendar: se recuerda en el dispositivo; sin elegir, el mes o, en el móvil, la lista.
const VIEW_STORAGE = 'tt.calendar.view';
function savedView(): ViewKey {
  try {
    const saved = localStorage.getItem(VIEW_STORAGE);
    if (views.some((v) => v.key === saved)) return saved as ViewKey;
  } catch {
    // Sin almacenamiento: la vista por defecto.
  }
  return window.matchMedia('(max-width: 639px)').matches ? 'listWeek' : 'dayGridMonth';
}

const view = ref<ViewKey>(savedView());
const startView = view.value;
const title = ref('');
const showingToday = ref(true);
const calendar = shallowRef<InstanceType<typeof FullCalendar> | null>(null);
const calendarApi = () => calendar.value?.getApi();

function changeView(key: ViewKey) {
  calendarApi()?.changeView(key);
  try {
    localStorage.setItem(VIEW_STORAGE, key);
  } catch {
    // Sin almacenamiento: vale para esta visita.
  }
}

const pad = (n: number) => String(n).padStart(2, '0');

// Lo de cada tipo, con el elemento ya estrechado (en la plantilla los partidos llevan `match` y los entrenamientos
// `training`).
const sessionOf = (e: AgendaEntry) => (e.type === 'session' ? e.session : null);
const matchOf = (e: AgendaEntry) => (e.type === 'squad' && e.item.kind === 'Match' ? e.item.match! : null);
const trainingOf = (e: AgendaEntry) => (e.type === 'squad' && e.item.kind === 'Training' ? e.item.training! : null);
const squadOf = (e: AgendaEntry) => (e.type === 'squad' ? e.squad : null);

const rival = (e: AgendaEntry) => opponentOf(matchOf(e)!, squadOf(e)!.teamId);
// Resultado del partido ya jugado para el equipo de esa plantilla; null en lo demás (también sin marcador).
const result = (e: AgendaEntry) => (e.type === 'squad' && e.item.kind === 'Match' && e.item.done ? outcomeFor(e.item.match!, e.squad.teamId) : null);
const unavailable = (e: AgendaEntry) => (e.type === 'squad' ? unavailableOf(e.item) : []);
// Partido con el acta oficial aún sin cerrar por el árbitro (ya jugado, con las alineaciones publicadas).
const sheetOpen = (e: AgendaEntry) => matchOf(e)?.officialSheetProvisional ?? false;
// La convocatoria del partido por jugar, como la ve el cuerpo técnico en «Lo próximo».
function callUpState(e: AgendaEntry): { label: string; tone: 'green' | 'amber' | 'slate'; due: boolean } {
  if (e.type !== 'squad') return { label: '', tone: 'slate', due: false };
  if (e.item.callUp?.status === 'Published') return { label: 'Convocatoria publicada', tone: 'green', due: false };
  if (e.item.isNext) return { label: callUpDueLabel(e.item.callUp?.status), tone: 'amber', due: true };
  if (e.item.callUp && !callUpClosed(e.item.match!)) return { label: 'Convocatoria en borrador', tone: 'amber', due: false };
  return { label: 'Sin convocatoria', tone: 'slate', due: false };
}
// Con más de una plantilla, de qué equipo es: su escudo y, si comparte escudo con otro, la letra del filial («B»).
const markedSquads = computed(() =>
  props.squads.length ? props.squads : [...new Map(props.entries.flatMap((e) => (e.type === 'squad' ? [[e.squad.id, e.squad] as const] : []))).values()],
);
const marks = computed(() => teamMarks(markedSquads.value.map((s) => ({ teamId: s.teamId, name: s.teamName, shortName: s.teamShortName, crestUrl: s.teamCrestUrl }))));
const teamOf = (e: AgendaEntry) =>
  props.multiSquad && e.type === 'squad'
    ? { name: e.squad.teamName, shortName: e.squad.teamShortName, crestUrl: e.squad.teamCrestUrl, mark: marks.value.get(e.squad.teamId) ?? null }
    : null;

function plainTitle(e: AgendaEntry) {
  const done = entryDone(e) ? ' · ya realizado' : '';
  const team = teamOf(e) ? `${teamOf(e)!.name} · ` : '';
  const session = sessionOf(e);
  if (session) return `Tu sesión: ${session.title} · ${session.kindLabel} · ${formatTime(session.startsAt)} · ${formatDurationMinutes(session.durationMinutes)}${done}`;
  const match = matchOf(e);
  if (match) {
    const played = result(e) ? resultText(match, squadOf(e)!.teamId) : null;
    const missing = unavailableSummary(unavailable(e));
    const open = sheetOpen(e) ? ` · ${sheetOpenLabel.toLowerCase()}` : '';
    return `${team}J${match.matchday} vs ${rival(e).name} · ${formatTime(match.kickoffAt)}${played ? ` · ${played.toLowerCase()}` : done}${open}${missing ? ` · ${missing}` : ''}`;
  }
  const training = trainingOf(e)!;
  return `${team}Entrenamiento: ${training.title} · ${training.kindLabel} · ${formatTime(training.startsAt)}${done}`;
}

const events = computed<EventInput[]>(() =>
  props.entries.map((e) => ({ id: entryKey(e), title: plainTitle(e), start: new Date(entryStart(e)), end: entryEnd(e), extendedProps: { entry: e } })),
);

// De 9 a 22 como poco, ampliadas si algo empieza antes o acaba después.
const hours = computed(() => {
  let min = 9;
  let max = 22;
  for (const e of props.entries) {
    const start = new Date(entryStart(e));
    const end = entryEnd(e);
    min = Math.min(min, start.getHours());
    max = Math.max(max, end.getDate() !== start.getDate() ? 24 : end.getHours() + (end.getMinutes() ? 1 : 0));
  }
  return { min: `${pad(min)}:00:00`, max: `${pad(max)}:00:00`, slots: (max - min) * 2 };
});

// Las medidas de TrainingCalendar: 40 px por media hora en Semana y Día y el mes entero en la pantalla, con
// sitio para dos cosas por día (si hay más, «+N más»).
const SLOT_PX = 40;
const HEADER_PX = 60;
const MONTH_ROW_PX = 90;
const MONTH_HEADER_PX = 36;
const LIST_SHORT_BELOW_PX = 336;
const SHORT_LIST_DAYS = { listDayFormat: { weekday: 'short' }, listDayAltFormat: { day: 'numeric', month: 'short' } } as const;
const box = ref<HTMLElement | null>(null);
const { width: boxWidth } = useElementSize(box);
const shortListDays = computed(() => boxWidth.value > 0 && boxWidth.value < LIST_SHORT_BELOW_PX);

function onDatesSet(info: DatesSetInfo) {
  view.value = info.view.type as ViewKey;
  title.value = info.view.title.charAt(0).toUpperCase() + info.view.title.slice(1);
  const now = new Date();
  showingToday.value = info.view.currentStart <= now && now < info.view.currentEnd;
  const last = new Date(info.end);
  last.setDate(last.getDate() - 1);
  emit('range', { from: toDateKey(info.start), to: toDateKey(last) });
}

function onEventClick(info: EventClickInfo) {
  info.jsEvent.preventDefault();
  const e = info.event.extendedProps.entry as AgendaEntry;
  if (e.type === 'session') emit('session', e.session);
  else if (e.item.kind === 'Match') emit('match', e.squad, e.item.match!);
  else emit('training', e.squad, e.item.training!);
}

function onDateClick(info: DateClickInfo) {
  const byHours = info.view.type.startsWith('timeGrid');
  emit('plan', toDateKey(info.date), byHours ? `${pad(info.date.getHours())}:${pad(info.date.getMinutes())}` : null);
}

const options = computed<CalendarOptions>(() => ({
  plugins: [breezyTheme, dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin],
  locale: esLocale,
  initialView: startView,
  headerToolbar: false,
  firstDay: 1,
  height: 'auto',
  views: {
    dayGridMonth: { height: undefined, contentHeight: 6 * MONTH_ROW_PX + MONTH_HEADER_PX, expandRows: true, dayMaxEvents: true },
    timeGrid: { height: undefined, contentHeight: hours.value.slots * SLOT_PX + HEADER_PX, expandRows: true },
    timeGridWeek: { titleFormat: { day: 'numeric', month: 'long', year: 'numeric' } },
  },
  allDaySlot: false,
  nowIndicator: true,
  navLinks: true,
  navLinkDayClick: 'timeGridDay',
  dayMaxEvents: 3,
  eventDisplay: 'block',
  eventColor: 'transparent',
  slotDuration: '00:30:00',
  slotMinTime: hours.value.min,
  slotMaxTime: hours.value.max,
  slotHeaderFormat: { hour: '2-digit', minute: '2-digit', hour12: false },
  eventTimeFormat: { hour: '2-digit', minute: '2-digit', hour12: false },
  ...(shortListDays.value ? SHORT_LIST_DAYS : {}),
  noEventsText: props.withSquads ? 'Ni partidos, ni entrenamientos, ni sesiones en estos días.' : 'Nada planificado en estos días.',
  events: events.value,
  datesSet: onDatesSet,
  eventClick: onEventClick,
  dateClick: onDateClick,
}));

// Aspecto de cada cosa: el partido relleno (el jugado, del color de su resultado), el entrenamiento de la plantilla con el
// fondo del color de su tipo, la sesión propia en blanco con la franja de su tipo, y lo ya pasado apagado.
const doneClass = 'border-dashed border-slate-300 bg-surface-2/70 text-slate-500';
const matchClass = 'border-action bg-action text-white shadow-sm';
const matchDoneClass = 'border-dashed border-brand-500/40 bg-brand-500/10 text-slate-500';
const sessionClass = 'border-line bg-surface text-slate-800 shadow-sm';

function chipClass(e: AgendaEntry) {
  const r = result(e);
  if (r) return `${resultStyle[r].tint} ${resultStyle[r].bar} border-l-[3px] text-slate-700`;
  const done = entryDone(e);
  if (matchOf(e)) return done ? matchDoneClass : matchClass;
  if (done) return doneClass;
  const session = sessionOf(e);
  if (session) return `${sessionClass} border-l-[3px] ${trainingKindStyle[session.kind].bar}`;
  return trainingKindStyle[trainingOf(e)!.kind].chip;
}
// En Semana y Día, la franja del tipo (la sesión propia ya la lleva).
const barClass = (e: AgendaEntry) => (trainingOf(e) && !entryDone(e) ? `border-l-4 ${trainingKindStyle[trainingOf(e)!.kind].bar}` : '');
const dotClass = (e: AgendaEntry) => {
  if (entryDone(e)) return 'border-slate-300';
  const kind = sessionOf(e)?.kind ?? trainingOf(e)!.kind;
  return trainingKindStyle[kind].dot;
};

const legendResults = ['win', 'draw', 'loss'] as const;
// Lo que está abierto: su sesión o el entrenamiento de una plantilla.
const isSelected = (e: AgendaEntry) => props.selectedId !== null && (sessionOf(e)?.id ?? trainingOf(e)?.id) === props.selectedId;
const entryOf = (arg: { event: { extendedProps: Record<string, unknown> } }) => arg.event.extendedProps.entry as AgendaEntry;
const endTime = (e: AgendaEntry) => formatTime(entryEnd(e).toISOString());
const itemsCount = (e: AgendaEntry) => sessionOf(e)?.items.length ?? trainingOf(e)?.itemsCount ?? 0;
const location = (e: AgendaEntry) => sessionOf(e)?.location ?? trainingOf(e)?.location ?? null;
const hasUnavailable = computed(() => props.entries.some((e) => unavailable(e).length > 0));
const hasSheetOpen = computed(() => props.entries.some(sheetOpen));
// Minutos de lo que no es partido, para la lista.
const durationOf = (e: AgendaEntry) => formatDurationMinutes(entryMinutes(e));
</script>

<template>
  <div class="tt-calendar">
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 flex-wrap items-center gap-1">
        <button type="button" class="btn-ghost px-2" aria-label="Anterior" title="Anterior" @click="calendarApi()?.prev()"><Icon icon="chevron-left" class="h-4 w-4" /></button>
        <button type="button" class="btn-ghost px-2" aria-label="Siguiente" title="Siguiente" @click="calendarApi()?.next()"><Icon icon="chevron-right" class="h-4 w-4" /></button>
        <button type="button" class="btn-ghost px-2 text-xs" :disabled="showingToday" @click="calendarApi()?.today()">Hoy</button>
        <h2 class="ml-1 min-w-0 break-words text-lg font-semibold text-slate-900" aria-live="polite">{{ title }}</h2>
      </div>
      <ResponsiveTabs
        :items="views.map((v) => ({ key: v.key, label: v.label, icon: v.icon, title: v.hint }))"
        :model-value="view"
        label="Vista del calendario"
        variant="segmented"
        @update:model-value="(key) => changeView(key as ViewKey)"
      />
    </div>

    <div ref="box" class="overflow-hidden rounded-xl border border-line bg-surface text-sm" :class="`tt-calendar--${view}`">
      <FullCalendar ref="calendar" :options="options">
        <template #eventContent="arg">
          <!-- Lista: una línea con todo lo importante -->
          <div v-if="arg.view.type === 'listWeek'" class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1" :title="arg.event.title">
            <span class="w-full shrink-0 text-xs font-semibold tabular-nums text-slate-500 sm:w-24">{{ formatTime(entryStart(entryOf(arg))) }} – {{ endTime(entryOf(arg)) }}</span>
            <CalendarTeamMark v-if="teamOf(entryOf(arg))" class="text-slate-700" :team="teamOf(entryOf(arg))!" />
            <template v-if="matchOf(entryOf(arg))">
              <Icon icon="futbol" class="h-3 w-3 shrink-0 text-brand-500" />
              <span class="font-semibold text-slate-900">J{{ matchOf(entryOf(arg))!.matchday }}</span>
              <TeamName class="min-w-0 font-medium text-slate-900" prefix="vs" bare-crest :name="rival(entryOf(arg)).name" :crest-url="rival(entryOf(arg)).crestUrl" :short-name="rival(entryOf(arg)).shortName" />
              <MatchResultPill v-if="result(entryOf(arg))" :match="matchOf(entryOf(arg))!" :team-id="squadOf(entryOf(arg))!.teamId" />
              <Badge v-else-if="entryDone(entryOf(arg))" tone="slate"><Icon icon="check" class="mr-1 h-2.5 w-2.5" />Jugado<template v-if="scoreOf(matchOf(entryOf(arg))!)"> · {{ scoreOf(matchOf(entryOf(arg))!) }}</template></Badge>
              <Badge v-else :tone="callUpState(entryOf(arg)).tone">
                <Icon v-if="callUpState(entryOf(arg)).due" icon="triangle-exclamation" class="mr-1 h-2.5 w-2.5" />{{ callUpState(entryOf(arg)).label }}
              </Badge>
              <SheetOpenBadge v-if="sheetOpen(entryOf(arg))" />
              <Badge v-if="unavailable(entryOf(arg)).length" tone="red"><Icon icon="ban" class="mr-1 h-2.5 w-2.5" />{{ unavailable(entryOf(arg)).length }} no {{ unavailable(entryOf(arg)).length === 1 ? 'disponible' : 'disponibles' }}</Badge>
            </template>
            <template v-else>
              <span class="inline-flex min-w-0 items-center gap-2">
                <Icon v-if="sessionOf(entryOf(arg))" icon="pen" class="h-3 w-3 shrink-0" :class="entryDone(entryOf(arg)) ? 'text-slate-400' : 'text-slate-500'" aria-label="Tu sesión" />
                <span v-else class="h-2.5 w-2.5 shrink-0 rounded-full border-2" :class="dotClass(entryOf(arg))" />
                <span class="font-medium" :class="entryDone(entryOf(arg)) ? 'text-slate-500' : 'text-slate-900'">{{ sessionOf(entryOf(arg))?.title ?? trainingOf(entryOf(arg))!.title }}</span>
              </span>
              <span class="text-xs text-slate-500">
                {{ sessionOf(entryOf(arg)) ? 'Tu sesión' : 'Entrenamiento' }} · {{ sessionOf(entryOf(arg))?.kindLabel ?? trainingOf(entryOf(arg))!.kindLabel }} · {{ durationOf(entryOf(arg)) }}<template v-if="itemsCount(entryOf(arg))"> · {{ itemsCount(entryOf(arg)) }} ejercicios</template><template v-if="location(entryOf(arg))"> · {{ location(entryOf(arg)) }}</template>
              </span>
              <Badge v-if="entryDone(entryOf(arg))" tone="slate"><Icon icon="check" class="mr-1 h-2.5 w-2.5" />Realizado</Badge>
              <Badge v-else-if="trainingOf(entryOf(arg))?.counts.willMiss" tone="amber">{{ trainingOf(entryOf(arg))!.counts.willMiss }} faltan</Badge>
            </template>
          </div>

          <!-- Semana y día: bloque del alto de su duración -->
          <div
            v-else-if="arg.view.type.startsWith('timeGrid')"
            class="flex h-full w-full min-w-0 flex-col overflow-hidden rounded-md border px-1.5 py-1 text-left text-xs leading-tight transition hover:brightness-105 [&>*]:shrink-0"
            :class="[chipClass(entryOf(arg)), barClass(entryOf(arg)), isSelected(entryOf(arg)) ? 'ring-2 ring-brand-400' : '']"
            :title="arg.event.title"
          >
            <span class="flex min-w-0 items-center gap-x-1 gap-y-0.5 tabular-nums" :class="arg.isShort ? '' : 'flex-wrap'">
              <CalendarTeamMark v-if="teamOf(entryOf(arg))" :team="teamOf(entryOf(arg))!" />
              <Icon v-if="matchOf(entryOf(arg))" icon="futbol" class="h-2.5 w-2.5 shrink-0" />
              <Icon v-else-if="entryDone(entryOf(arg))" icon="check" class="h-2.5 w-2.5 shrink-0" aria-label="Realizado" />
              <Icon v-else-if="sessionOf(entryOf(arg))" icon="pen" class="h-2.5 w-2.5 shrink-0" aria-label="Tu sesión" />
              <span class="opacity-90">{{ formatTime(entryStart(entryOf(arg))) }}<template v-if="!arg.isShort && !arg.isNarrow"> – {{ endTime(entryOf(arg)) }}</template></span>
              <span v-if="arg.isShort" class="truncate font-semibold">{{ matchOf(entryOf(arg)) ? `J${matchOf(entryOf(arg))!.matchday} ${rival(entryOf(arg)).shortName ?? rival(entryOf(arg)).name}` : sessionOf(entryOf(arg))?.title ?? trainingOf(entryOf(arg))!.title }}</span>
            </span>
            <template v-if="arg.isShort" />
            <template v-else-if="matchOf(entryOf(arg))">
              <span class="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5 font-semibold">
                J{{ matchOf(entryOf(arg))!.matchday }}
                <TeamName class="min-w-0 grow basis-5" truncate bare-crest :name="rival(entryOf(arg)).name" :crest-url="rival(entryOf(arg)).crestUrl" :short-name="rival(entryOf(arg)).shortName" />
                <MatchResultPill v-if="result(entryOf(arg))" class="ml-auto" :match="matchOf(entryOf(arg))!" :team-id="squadOf(entryOf(arg))!.teamId" />
                <span v-else-if="entryDone(entryOf(arg)) && scoreOf(matchOf(entryOf(arg))!)" class="ml-auto shrink-0 tabular-nums">{{ scoreOf(matchOf(entryOf(arg))!) }}</span>
              </span>
              <span v-if="matchOf(entryOf(arg))!.venue" class="truncate opacity-80">{{ matchOf(entryOf(arg))!.venue }}</span>
              <span v-if="sheetOpen(entryOf(arg))" class="truncate font-semibold text-warning-strong" :title="sheetOpenHint"><Icon icon="hourglass-half" class="mr-0.5 h-2.5 w-2.5" />{{ sheetOpenShortLabel }}</span>
              <span v-if="unavailable(entryOf(arg)).length" class="truncate font-semibold"><Icon icon="ban" class="mr-0.5 h-2.5 w-2.5" />{{ unavailable(entryOf(arg)).length }} no {{ unavailable(entryOf(arg)).length === 1 ? 'disponible' : 'disponibles' }}</span>
              <span v-if="!entryDone(entryOf(arg))" class="mt-auto truncate opacity-90" :class="callUpState(entryOf(arg)).due ? 'font-semibold' : ''">
                <Icon v-if="callUpState(entryOf(arg)).due" icon="triangle-exclamation" class="mr-0.5 h-2.5 w-2.5" />{{ callUpState(entryOf(arg)).label }}
              </span>
            </template>
            <template v-else>
              <span class="truncate font-semibold">{{ sessionOf(entryOf(arg))?.title ?? trainingOf(entryOf(arg))!.title }}</span>
              <span class="truncate opacity-80">
                {{ sessionOf(entryOf(arg)) ? 'Tu sesión' : 'Entrenamiento' }} · {{ sessionOf(entryOf(arg))?.kindLabel ?? trainingOf(entryOf(arg))!.kindLabel }}<template v-if="location(entryOf(arg))"> · {{ location(entryOf(arg)) }}</template>
              </span>
              <span class="mt-auto flex flex-wrap gap-x-2 opacity-90">
                <span v-if="itemsCount(entryOf(arg))">{{ itemsCount(entryOf(arg)) }} ejercicios</span>
                <span v-if="!entryDone(entryOf(arg)) && trainingOf(entryOf(arg))?.counts.willMiss" class="text-warning">{{ trainingOf(entryOf(arg))!.counts.willMiss }} faltan</span>
                <span v-if="trainingOf(entryOf(arg))?.started && trainingOf(entryOf(arg))!.counts.attended">{{ trainingOf(entryOf(arg))!.counts.attended }} vinieron</span>
              </span>
            </template>
          </div>

          <!-- Mes: una pastilla por cosa (en estrecho, solo la hora o el resultado: el aspecto ya dice qué es) -->
          <div
            v-else
            class="flex w-full min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5 rounded border py-0.5 text-left font-medium leading-tight transition hover:brightness-105"
            :class="[chipClass(entryOf(arg)), isSelected(entryOf(arg)) ? 'ring-2 ring-brand-400' : '', arg.isNarrow ? 'justify-center px-0 text-2xs' : 'px-1 text-xs']"
            :title="arg.event.title"
          >
            <CalendarTeamMark v-if="teamOf(entryOf(arg)) && !arg.isNarrow" :team="teamOf(entryOf(arg))!" />
            <!-- Partido jugado: sin hora (ya no importa) para que quepan el rival y el resultado -->
            <template v-if="result(entryOf(arg))">
              <MatchResultPill v-if="arg.isNarrow" size="xs" :match="matchOf(entryOf(arg))!" :team-id="squadOf(entryOf(arg))!.teamId" />
              <template v-else>
                <span class="shrink-0 font-semibold">J{{ matchOf(entryOf(arg))!.matchday }}</span>
                <TeamName class="min-w-0 grow basis-5" truncate bare-crest :name="rival(entryOf(arg)).name" :crest-url="rival(entryOf(arg)).crestUrl" :short-name="rival(entryOf(arg)).shortName" />
                <Icon v-if="sheetOpen(entryOf(arg))" icon="hourglass-half" class="ml-auto h-2.5 w-2.5 shrink-0 text-warning-strong" :aria-label="sheetOpenLabel" />
                <MatchResultPill :class="sheetOpen(entryOf(arg)) ? '' : 'ml-auto'" size="xs" :match="matchOf(entryOf(arg))!" :team-id="squadOf(entryOf(arg))!.teamId" />
              </template>
            </template>
            <!-- Lo demás: hora y lo que sea -->
            <template v-else>
              <template v-if="!arg.isNarrow">
                <Icon v-if="matchOf(entryOf(arg))" icon="futbol" class="h-2.5 w-2.5 shrink-0" />
                <Icon v-else-if="entryDone(entryOf(arg))" icon="check" class="h-2.5 w-2.5 shrink-0" aria-label="Realizado" />
                <Icon v-else-if="sessionOf(entryOf(arg))" icon="pen" class="h-2.5 w-2.5 shrink-0" aria-label="Tu sesión" />
              </template>
              <span class="shrink-0 tabular-nums">{{ formatTime(entryStart(entryOf(arg))) }}</span>
              <template v-if="!arg.isNarrow">
                <template v-if="matchOf(entryOf(arg))">
                  <span class="shrink-0 font-semibold">J{{ matchOf(entryOf(arg))!.matchday }}</span>
                  <TeamName class="min-w-0 grow basis-5" truncate bare-crest :name="rival(entryOf(arg)).name" :crest-url="rival(entryOf(arg)).crestUrl" :short-name="rival(entryOf(arg)).shortName" />
                  <span v-if="entryDone(entryOf(arg)) && scoreOf(matchOf(entryOf(arg))!)" class="ml-auto shrink-0 tabular-nums">{{ scoreOf(matchOf(entryOf(arg))!) }}</span>
                  <span v-else-if="unavailable(entryOf(arg)).length" class="ml-auto inline-flex shrink-0 items-center gap-0.5 tabular-nums" aria-label="No disponibles"><Icon icon="ban" class="h-2.5 w-2.5" />{{ unavailable(entryOf(arg)).length }}</span>
                </template>
                <span v-else class="min-w-0 grow basis-8 truncate">{{ sessionOf(entryOf(arg))?.title ?? trainingOf(entryOf(arg))!.title }}</span>
              </template>
            </template>
          </div>
        </template>
      </FullCalendar>
    </div>

    <!-- Leyenda: qué es cada cosa y qué está ya hecho -->
    <p class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
      <template v-if="withSquads">
        <span class="inline-flex items-center gap-1.5"><span class="inline-flex h-3.5 w-5 items-center justify-center rounded border border-action bg-action text-white"><Icon icon="futbol" class="h-2 w-2" /></span>Partido de tu plantilla</span>
        <span class="inline-flex items-center gap-1.5"><span class="h-3.5 w-5 rounded border border-brand-500/40 bg-brand-500/10"></span>Entrenamiento de tu plantilla (el color, su tipo)</span>
      </template>
      <span class="inline-flex items-center gap-1.5">
        <span class="inline-flex h-3.5 w-5 items-center justify-center rounded border border-l-[3px] border-line border-l-brand-500 bg-surface text-slate-500"><Icon icon="pen" class="h-2 w-2" /></span>Tu sesión, solo para ti (la franja, su tipo)
      </span>
      <span class="inline-flex items-center gap-1.5"><span class="inline-flex h-3.5 w-5 items-center justify-center rounded border border-dashed border-slate-300 bg-surface-2/70 text-slate-500"><Icon icon="check" class="h-2 w-2" /></span>Ya pasado</span>
      <template v-if="withSquads">
        <span class="inline-flex items-center gap-1.5" title="Partidos jugados: verde si se ganó, amarillo si se empató y rojo si se perdió, con el marcador">
          <span class="inline-flex overflow-hidden rounded text-2xs font-bold leading-none">
            <span v-for="r in legendResults" :key="r" class="grid h-3.5 w-3.5 place-items-center" :class="resultStyle[r].solid">{{ outcomeLabels[r] }}</span>
          </span>
          Ganado, empatado o perdido
        </span>
        <span v-if="hasUnavailable" class="inline-flex items-center gap-1.5" title="En los partidos por jugar: sancionados (5.ª amarilla, expulsión o sanción del comité de competición) y lesionados"><Icon icon="ban" class="h-3 w-3 text-danger" />No disponibles</span>
        <span v-if="hasSheetOpen" class="inline-flex items-center gap-1.5" :title="sheetOpenHint"><Icon icon="hourglass-half" class="h-3 w-3 text-warning-strong" />{{ sheetOpenLabel }}</span>
      </template>
      <span class="hidden items-center gap-1.5 sm:inline-flex"><Icon icon="calendar-day" class="h-3 w-3" />Pulsa un hueco para preparar ahí</span>
    </p>
  </div>
</template>
