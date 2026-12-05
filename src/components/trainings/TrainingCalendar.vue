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
import './calendar-theme.css';
import MatchResultPill from '@/components/matches/MatchResultPill.vue';
import { outcomeFor, outcomeLabels, resultStyle, resultText } from '@/components/matches/matchResult';
import Badge from '@/components/ui/Badge.vue';
import SheetOpenBadge from '@/components/sheet/SheetOpenBadge.vue';
import { sheetOpenHint, sheetOpenLabel, sheetOpenShortLabel } from '@/components/sheet/sheetOpen';
import ResponsiveTabs from '@/components/ui/ResponsiveTabs.vue';
import TeamName from '@/components/teams/TeamName.vue';
import CalendarTeamMark from '@/components/trainings/CalendarTeamMark.vue';
import { callUpClosed, callUpDueLabel } from '@/components/trainings/callUpState';
import { trainingKindStyle } from '@/components/trainings/trainingKinds';
import { unavailableOf, unavailableSummary } from '@/components/trainings/unavailable';
import type { MatchDto, TrainingSummaryDto } from '@/types/api';
import type { AgendaCalendarItem } from '@/types/clubAgenda';
import { opponentOf } from '@/utils/crests';
import { formatDurationMinutes, formatTime, toDateKey } from '@/utils/format';

/**
 * Calendario de la plantilla con FullCalendar (tema Breezy con los colores de la app) en cuatro vistas: el mes entero,
 * la semana y el día por horas, y la semana en lista (la cómoda en el móvil). El padre carga la agenda del rango que se
 * ve (`range`) y decide qué pasa al pulsar un hueco, una sesión o un partido.
 *
 * Los partidos van rellenos y con balón; los entrenamientos, con borde del color de su tipo. Lo ya realizado se atenúa
 * y lleva un check, para distinguirlo de un vistazo de lo pendiente; el partido jugado, en cambio, se pinta del color de
 * su resultado (verde si se ganó, amarillo si se empató y rojo si se perdió) con la letra y el marcador.
 *
 * En la agenda del club junta las plantillas de varios equipos: cada evento trae su equipo (`team`), que decide el rival
 * y el resultado y sale delante con su escudo (el filial, que comparte escudo con el primer equipo, con su letra al
 * lado). Ahí el mes enseña todos los eventos de cada día, con las filas tan altas como el día más cargado.
 *
 * Los escudos van sin el círculo de fondo (`bare`): encima del relleno de un partido, el círculo claro era una mancha.
 */
const props = withDefaults(
  defineProps<{
    items: AgendaCalendarItem[];
    /** Equipo de la plantilla, para saber quién es el rival (si el evento no trae el suyo). */
    teamId?: string;
    canPlan?: boolean;
    selectedId?: string | null;
  }>(),
  { teamId: '', canPlan: false, selectedId: null },
);
const emit = defineEmits<{
  select: [session: TrainingSummaryDto];
  /** Con el evento, para saber de qué equipo es cuando el calendario junta varios. */
  match: [match: MatchDto, item: AgendaCalendarItem];
  /** Día pulsado y, en las vistas por horas, la hora del hueco. */
  plan: [dateKey: string, time: string | null];
  /** Días que se ven (de `from` a `to`, ambos incluidos): el padre carga su agenda. */
  range: [range: { from: string; to: string }];
}>();

type ViewKey = 'dayGridMonth' | 'timeGridWeek' | 'timeGridDay' | 'listWeek';
const views: { key: ViewKey; label: string; icon: string; hint: string }[] = [
  { key: 'dayGridMonth', label: 'Mes', icon: 'calendar-days', hint: 'El mes entero de un vistazo' },
  { key: 'timeGridWeek', label: 'Semana', icon: 'calendar-week', hint: 'La semana por horas' },
  { key: 'timeGridDay', label: 'Día', icon: 'calendar-day', hint: 'Un día por horas, con todo el detalle' },
  { key: 'listWeek', label: 'Lista', icon: 'table-list', hint: 'La semana en lista' },
];

// La vista elegida se recuerda en el dispositivo; sin elegir, el mes en pantallas anchas y la lista en el móvil.
const VIEW_STORAGE = 'tt.calendar.view';
function savedView(): ViewKey {
  try {
    const saved = localStorage.getItem(VIEW_STORAGE);
    if (views.some((v) => v.key === saved)) return saved as ViewKey;
  } catch {
    // Sin almacenamiento (modo privado): se usa la vista por defecto.
  }
  return window.matchMedia('(max-width: 639px)').matches ? 'listWeek' : 'dayGridMonth';
}

const view = ref<ViewKey>(savedView());
const startView = view.value;
const title = ref('');
const showingToday = ref(true);
const calendar = shallowRef<InstanceType<typeof FullCalendar> | null>(null);
const api = () => calendar.value?.getApi();

function changeView(key: ViewKey) {
  api()?.changeView(key);
  try {
    localStorage.setItem(VIEW_STORAGE, key);
  } catch {
    // Sin almacenamiento: la vista vale para esta visita.
  }
}

const MATCH_MINUTES = 105;
const minutesOf = (item: AgendaCalendarItem) => (item.kind === 'Match' ? MATCH_MINUTES : item.training!.durationMinutes);
// Con varios equipos, un partido entre dos del club sale dos veces: una por equipo.
const itemKey = (item: AgendaCalendarItem) => `${item.team?.teamId ?? ''}${item.kind === 'Match' ? `m:${item.match!.id}` : `t:${item.training!.id}`}`;
const teamOf = (item: AgendaCalendarItem) => item.team?.teamId ?? props.teamId;
const rival = (match: MatchDto, item: AgendaCalendarItem) => opponentOf(match, teamOf(item));
const score = (match: MatchDto) => (match.homeGoals !== null && match.awayGoals !== null ? `${match.homeGoals}-${match.awayGoals}` : null);
// Resultado del partido ya jugado para el equipo de la plantilla; null en lo demás (también si aún no hay marcador).
const result = (item: AgendaCalendarItem) => (item.kind === 'Match' && item.done ? outcomeFor(item.match!, teamOf(item)) : null);
// Cómo va la convocatoria de un partido por jugar: la del próximo, mientras no esté enviada, va en ámbar para quien la
// prepara; la de uno ya empezado que no se envió, como «Sin convocatoria» (al empezar se cierra).
function callUpState(item: AgendaCalendarItem): { label: string; tone: 'green' | 'amber' | 'slate'; due: boolean } {
  if (item.callUp?.status === 'Published') return { label: 'Convocatoria publicada', tone: 'green', due: false };
  if (props.canPlan && item.isNext) return { label: callUpDueLabel(item.callUp?.status), tone: 'amber', due: true };
  if (item.callUp && !callUpClosed(item.match!)) return { label: 'Convocatoria en borrador', tone: 'amber', due: false };
  return { label: 'Sin convocatoria', tone: 'slate', due: false };
}
const pad = (n: number) => String(n).padStart(2, '0');

function plainTitle(item: AgendaCalendarItem) {
  const state = item.done ? ' · ya realizado' : '';
  const team = item.team ? `${item.team.name} · ` : '';
  if (item.kind === 'Match') {
    const played = item.done ? resultText(item.match!, teamOf(item)) : null;
    const missing = unavailableSummary(unavailableOf(item));
    const open = item.match!.officialSheetProvisional ? ` · ${sheetOpenLabel.toLowerCase()}` : '';
    return `${team}J${item.match!.matchday} vs ${rival(item.match!, item).name} · ${formatTime(item.startsAt)}${played ? ` · ${played.toLowerCase()}` : state}${open}${missing ? ` · ${missing}` : ''}`;
  }
  return `${team}${item.training!.title} · ${item.training!.kindLabel} · ${formatTime(item.startsAt)}${state}`;
}

// `order`: el de la agenda que llega (por hora, tipo y equipo), para que a la misma hora salgan como en «Lo próximo».
const events = computed<EventInput[]>(() =>
  props.items.map((item, order) => {
    const start = new Date(item.startsAt);
    return { id: itemKey(item), title: plainTitle(item), start, end: new Date(start.getTime() + minutesOf(item) * 60_000), extendedProps: { item, order } };
  }),
);

// La agenda del club (eventos con su equipo) junta varios partidos el mismo día: en el mes se ven todos y la fila crece
// lo que haga falta, en vez de esconderlos tras «+N más».
const severalTeams = computed(() => props.items.some((item) => item.team));
const mostInADay = computed(() => {
  const perDay = new Map<string, number>();
  for (const item of props.items) {
    const day = toDateKey(new Date(item.startsAt));
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
  }
  return Math.max(0, ...perDay.values());
});

// Horas de las vistas por horas: de 9 a 22 como poco, ampliadas si algo empieza antes o acaba después.
const hours = computed(() => {
  let min = 9;
  let max = 22;
  for (const item of props.items) {
    const start = new Date(item.startsAt);
    const end = new Date(start.getTime() + minutesOf(item) * 60_000);
    min = Math.min(min, start.getHours());
    max = Math.max(max, end.getDate() !== start.getDate() ? 24 : end.getHours() + (end.getMinutes() ? 1 : 0));
  }
  return { min: `${pad(min)}:00:00`, max: `${pad(max)}:00:00`, slots: (max - min) * 2 };
});

// Alto de cada media hora en Semana y Día (más que el del tema, para que una sesión de 45 minutos enseñe hora, título y
// tipo). Se fija el alto del contenido y las filas se estiran hasta llenarlo; HEADER_PX es la fila de los días.
const SLOT_PX = 40;
const HEADER_PX = 60;
// El mes entero tiene que caber en la pantalla sin desplazar: seis semanas de alto fijo, con sitio para dos cosas por día
// (un partido y un entrenamiento); si hay más, «+N más».
const MONTH_ROW_PX = 90;
const MONTH_HEADER_PX = 36;
// Lo que ocupa en el mes el número del día, cada pastilla (la del partido, con el escudo del rival) y el margen de abajo.
const MONTH_DAY_TOP_PX = 32;
const MONTH_EVENT_PX = 32;
const MONTH_ROW_END_PX = 8;
const monthRowPx = computed(() =>
  severalTeams.value ? Math.max(MONTH_ROW_PX, MONTH_DAY_TOP_PX + mostInADay.value * MONTH_EVENT_PX + MONTH_ROW_END_PX) : MONTH_ROW_PX,
);

// En la lista, la columna del día es la cuarta parte de la fila: en un calendario estrecho no caben «miércoles» ni
// «septiembre», que se montan sobre lo de al lado, así que ahí el día y la fecha van cortos («mié» y «23 sept»).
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

function open(item: AgendaCalendarItem) {
  if (item.kind === 'Match') emit('match', item.match!, item);
  else emit('select', item.training!);
}

function onEventClick(info: EventClickInfo) {
  info.jsEvent.preventDefault();
  open(info.event.extendedProps.item as AgendaCalendarItem);
}

function onDateClick(info: DateClickInfo) {
  if (!props.canPlan) return;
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
    dayGridMonth: { height: undefined, contentHeight: 6 * monthRowPx.value + MONTH_HEADER_PX, expandRows: true, dayMaxEvents: !severalTeams.value },
    timeGrid: { height: undefined, contentHeight: hours.value.slots * SLOT_PX + HEADER_PX, expandRows: true },
    timeGridWeek: { titleFormat: { day: 'numeric', month: 'long', year: 'numeric' } },
  },
  allDaySlot: false,
  nowIndicator: true,
  navLinks: true,
  navLinkDayClick: 'timeGridDay',
  dayMaxEvents: 3,
  eventDisplay: 'block',
  eventOrder: 'start,order',
  eventColor: 'transparent',
  slotDuration: '00:30:00',
  slotMinTime: hours.value.min,
  slotMaxTime: hours.value.max,
  slotHeaderFormat: { hour: '2-digit', minute: '2-digit', hour12: false },
  eventTimeFormat: { hour: '2-digit', minute: '2-digit', hour12: false },
  ...(shortListDays.value ? SHORT_LIST_DAYS : {}),
  noEventsText: 'Nada preparado en estos días.',
  events: events.value,
  datesSet: onDatesSet,
  eventClick: onEventClick,
  dateClick: onDateClick,
}));

// Aspecto de cada elemento: partido relleno, entrenamiento con el color de su tipo (trainingKinds.ts) y lo realizado
// apagado.
const doneClass = 'border-dashed border-slate-300 bg-surface-2/70 text-slate-500';
const matchClass = 'border-action bg-action text-white shadow-sm';
const matchDoneClass = 'border-dashed border-brand-500/40 bg-brand-500/10 text-slate-500';

function chipClass(item: AgendaCalendarItem) {
  const r = result(item);
  if (r) return `${resultStyle[r].tint} ${resultStyle[r].bar} border-l-[3px] text-slate-700`;
  if (item.kind === 'Match') return item.done ? matchDoneClass : matchClass;
  return item.done ? doneClass : trainingKindStyle[item.training!.kind].chip;
}

const legendResults = ['win', 'draw', 'loss'] as const;
const isSelected = (item: AgendaCalendarItem) => item.kind === 'Training' && item.training!.id === props.selectedId;
const itemOf = (arg: { event: { extendedProps: Record<string, unknown> } }) => arg.event.extendedProps.item as AgendaCalendarItem;
const endTime = (item: AgendaCalendarItem) => formatTime(new Date(new Date(item.startsAt).getTime() + minutesOf(item) * 60_000).toISOString());
</script>

<template>
  <div class="tt-calendar">
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 flex-wrap items-center gap-1">
        <button type="button" class="btn-ghost px-2" aria-label="Anterior" title="Anterior" @click="api()?.prev()"><Icon icon="chevron-left" class="h-4 w-4" /></button>
        <button type="button" class="btn-ghost px-2" aria-label="Siguiente" title="Siguiente" @click="api()?.next()"><Icon icon="chevron-right" class="h-4 w-4" /></button>
        <button type="button" class="btn-ghost px-2 text-xs" :disabled="showingToday" @click="api()?.today()">Hoy</button>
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
            <span class="w-full shrink-0 text-xs font-semibold tabular-nums text-slate-500 sm:w-24">{{ formatTime(itemOf(arg).startsAt) }} – {{ endTime(itemOf(arg)) }}</span>
            <CalendarTeamMark v-if="itemOf(arg).team" class="text-slate-700" :team="itemOf(arg).team!" />
            <template v-if="itemOf(arg).kind === 'Match'">
              <Icon icon="futbol" class="h-3 w-3 shrink-0 text-brand-500" />
              <span class="font-semibold text-slate-900">J{{ itemOf(arg).match!.matchday }}</span>
              <TeamName class="min-w-0 font-medium text-slate-900" prefix="vs" bare-crest :name="rival(itemOf(arg).match!, itemOf(arg)).name" :crest-url="rival(itemOf(arg).match!, itemOf(arg)).crestUrl" :short-name="rival(itemOf(arg).match!, itemOf(arg)).shortName" />
              <MatchResultPill v-if="result(itemOf(arg))" :match="itemOf(arg).match!" :team-id="teamOf(itemOf(arg))" />
              <Badge v-else-if="itemOf(arg).done" tone="slate"><Icon icon="check" class="mr-1 h-2.5 w-2.5" />Jugado<template v-if="score(itemOf(arg).match!)"> · {{ score(itemOf(arg).match!) }}</template></Badge>
              <Badge v-else :tone="callUpState(itemOf(arg)).tone">
                <Icon v-if="callUpState(itemOf(arg)).due" icon="triangle-exclamation" class="mr-1 h-2.5 w-2.5" />{{ callUpState(itemOf(arg)).label }}
              </Badge>
              <SheetOpenBadge v-if="itemOf(arg).match!.officialSheetProvisional" />
              <Badge v-if="unavailableOf(itemOf(arg)).length" tone="red"><Icon icon="ban" class="mr-1 h-2.5 w-2.5" />{{ unavailableOf(itemOf(arg)).length }} no {{ unavailableOf(itemOf(arg)).length === 1 ? 'disponible' : 'disponibles' }}</Badge>
            </template>
            <template v-else>
              <span class="inline-flex min-w-0 items-center gap-2">
                <span class="h-2.5 w-2.5 shrink-0 rounded-full border-2" :class="itemOf(arg).done ? 'border-slate-300' : trainingKindStyle[itemOf(arg).training!.kind].dot" />
                <span class="font-medium" :class="itemOf(arg).done ? 'text-slate-500' : 'text-slate-900'">{{ itemOf(arg).training!.title }}</span>
              </span>
              <span class="text-xs text-slate-500">{{ itemOf(arg).training!.kindLabel }} · {{ formatDurationMinutes(itemOf(arg).training!.durationMinutes) }}<template v-if="itemOf(arg).training!.location"> · {{ itemOf(arg).training!.location }}</template></span>
              <Badge v-if="itemOf(arg).done" tone="slate"><Icon icon="check" class="mr-1 h-2.5 w-2.5" />Realizado</Badge>
              <Badge v-if="!itemOf(arg).done && itemOf(arg).training!.counts.willMiss" tone="amber">{{ itemOf(arg).training!.counts.willMiss }} faltan</Badge>
              <Badge v-if="itemOf(arg).training!.mine?.injured" tone="red">Estás lesionado</Badge>
              <Badge v-else-if="itemOf(arg).training!.mine?.status === 'WillMiss'" tone="amber">Has avisado</Badge>
            </template>
          </div>

          <!-- Semana y día: bloque del alto de su duración -->
          <div
            v-else-if="arg.view.type.startsWith('timeGrid')"
            class="flex h-full w-full min-w-0 flex-col overflow-hidden rounded-md border px-1.5 py-1 text-left text-xs leading-tight transition hover:brightness-105 [&>*]:shrink-0"
            :class="[chipClass(itemOf(arg)), itemOf(arg).kind === 'Training' && !itemOf(arg).done ? `border-l-4 ${trainingKindStyle[itemOf(arg).training!.kind].bar}` : '', isSelected(itemOf(arg)) ? 'ring-2 ring-brand-400' : '']"
            :title="arg.event.title"
          >
            <!-- Lo que no cabe en la columna baja a la línea siguiente en vez de cortarse (en los cortos, una sola línea) -->
            <span class="flex min-w-0 items-center gap-x-1 gap-y-0.5 tabular-nums" :class="arg.isShort ? '' : 'flex-wrap'">
              <CalendarTeamMark v-if="itemOf(arg).team" :team="itemOf(arg).team!" />
              <Icon v-if="result(itemOf(arg))" icon="futbol" class="h-2.5 w-2.5 shrink-0" />
              <Icon v-else-if="itemOf(arg).done" icon="check" class="h-2.5 w-2.5 shrink-0" aria-label="Realizado" />
              <Icon v-else-if="itemOf(arg).kind === 'Match'" icon="futbol" class="h-2.5 w-2.5 shrink-0" />
              <span class="opacity-90">{{ formatTime(itemOf(arg).startsAt) }}<template v-if="!arg.isShort && !arg.isNarrow"> – {{ endTime(itemOf(arg)) }}</template></span>
              <span v-if="arg.isShort" class="truncate font-semibold">{{ itemOf(arg).kind === 'Match' ? `J${itemOf(arg).match!.matchday} ${rival(itemOf(arg).match!, itemOf(arg)).shortName ?? rival(itemOf(arg).match!, itemOf(arg)).name}` : itemOf(arg).training!.title }}</span>
            </span>
            <template v-if="arg.isShort" />
            <template v-else-if="itemOf(arg).kind === 'Match'">
              <span class="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5 font-semibold">
                J{{ itemOf(arg).match!.matchday }}
                <TeamName class="min-w-0 grow basis-5" truncate bare-crest :name="rival(itemOf(arg).match!, itemOf(arg)).name" :crest-url="rival(itemOf(arg).match!, itemOf(arg)).crestUrl" :short-name="rival(itemOf(arg).match!, itemOf(arg)).shortName" />
                <MatchResultPill v-if="result(itemOf(arg))" class="ml-auto" :match="itemOf(arg).match!" :team-id="teamOf(itemOf(arg))" />
                <span v-else-if="itemOf(arg).done && score(itemOf(arg).match!)" class="ml-auto shrink-0 tabular-nums">{{ score(itemOf(arg).match!) }}</span>
              </span>
              <span v-if="itemOf(arg).match!.venue" class="truncate opacity-80">{{ itemOf(arg).match!.venue }}</span>
              <span v-if="itemOf(arg).match!.officialSheetProvisional" class="truncate font-semibold text-warning-strong" :title="sheetOpenHint"><Icon icon="hourglass-half" class="mr-0.5 h-2.5 w-2.5" />{{ sheetOpenShortLabel }}</span>
              <span v-if="unavailableOf(itemOf(arg)).length" class="truncate font-semibold"><Icon icon="ban" class="mr-0.5 h-2.5 w-2.5" />{{ unavailableOf(itemOf(arg)).length }} no {{ unavailableOf(itemOf(arg)).length === 1 ? 'disponible' : 'disponibles' }}</span>
              <span v-if="!itemOf(arg).done" class="mt-auto truncate opacity-90" :class="callUpState(itemOf(arg)).due ? 'font-semibold' : ''">
                <Icon v-if="callUpState(itemOf(arg)).due" icon="triangle-exclamation" class="mr-0.5 h-2.5 w-2.5" />{{ callUpState(itemOf(arg)).label }}
              </span>
            </template>
            <template v-else>
              <span class="truncate font-semibold">{{ itemOf(arg).training!.title }}</span>
              <span class="truncate opacity-80">
                {{ itemOf(arg).training!.kindLabel }}<template v-if="itemOf(arg).training!.location"> · {{ itemOf(arg).training!.location }}</template>
              </span>
              <span class="mt-auto flex flex-wrap gap-x-2 opacity-90">
                <span v-if="itemOf(arg).training!.itemsCount">{{ itemOf(arg).training!.itemsCount }} ejercicios</span>
                <span v-if="!itemOf(arg).done && itemOf(arg).training!.counts.willMiss" class="text-warning">{{ itemOf(arg).training!.counts.willMiss }} faltan</span>
                <span v-if="itemOf(arg).training!.started && itemOf(arg).training!.counts.attended">{{ itemOf(arg).training!.counts.attended }} vinieron</span>
                <span v-if="itemOf(arg).training!.mine?.injured" class="text-danger">Estás lesionado</span>
                <span v-else-if="itemOf(arg).training!.mine?.status === 'WillMiss'" class="text-warning">Has avisado</span>
              </span>
            </template>
          </div>

          <!-- Mes: una pastilla por elemento (en estrecho, solo la hora o el resultado: el relleno ya dice si es partido). Lo
               que no cabe baja a otra línea; el rival se queda en la primera mientras quepa su escudo (basis-5). -->
          <div
            v-else
            class="flex w-full min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5 rounded border py-0.5 text-left font-medium leading-tight transition hover:brightness-105"
            :class="[chipClass(itemOf(arg)), isSelected(itemOf(arg)) ? 'ring-2 ring-brand-400' : '', arg.isNarrow ? 'justify-center px-0 text-2xs' : 'px-1 text-xs']"
            :title="arg.event.title"
          >
            <CalendarTeamMark v-if="itemOf(arg).team && !arg.isNarrow" :team="itemOf(arg).team!" />
            <!-- Partido jugado: sin hora (ya no importa) para que quepan el rival y el resultado -->
            <template v-if="result(itemOf(arg))">
              <MatchResultPill v-if="arg.isNarrow" size="xs" :match="itemOf(arg).match!" :team-id="teamOf(itemOf(arg))" />
              <template v-else>
                <span class="shrink-0 font-semibold">J{{ itemOf(arg).match!.matchday }}</span>
                <TeamName class="min-w-0 grow basis-5" truncate bare-crest :name="rival(itemOf(arg).match!, itemOf(arg)).name" :crest-url="rival(itemOf(arg).match!, itemOf(arg)).crestUrl" :short-name="rival(itemOf(arg).match!, itemOf(arg)).shortName" />
                <Icon v-if="itemOf(arg).match!.officialSheetProvisional" icon="hourglass-half" class="ml-auto h-2.5 w-2.5 shrink-0 text-warning-strong" :aria-label="sheetOpenLabel" />
                <MatchResultPill :class="itemOf(arg).match!.officialSheetProvisional ? '' : 'ml-auto'" size="xs" :match="itemOf(arg).match!" :team-id="teamOf(itemOf(arg))" />
              </template>
            </template>
            <!-- Lo demás: hora y lo que sea -->
            <template v-else>
              <template v-if="!arg.isNarrow">
                <Icon v-if="itemOf(arg).done" icon="check" class="h-2.5 w-2.5 shrink-0" aria-label="Realizado" />
                <Icon v-else-if="itemOf(arg).kind === 'Match'" icon="futbol" class="h-2.5 w-2.5 shrink-0" />
              </template>
              <span class="shrink-0 tabular-nums">{{ formatTime(itemOf(arg).startsAt) }}</span>
              <template v-if="!arg.isNarrow">
                <template v-if="itemOf(arg).kind === 'Match'">
                  <span class="shrink-0 font-semibold">J{{ itemOf(arg).match!.matchday }}</span>
                  <TeamName class="min-w-0 grow basis-5" truncate bare-crest :name="rival(itemOf(arg).match!, itemOf(arg)).name" :crest-url="rival(itemOf(arg).match!, itemOf(arg)).crestUrl" :short-name="rival(itemOf(arg).match!, itemOf(arg)).shortName" />
                  <span v-if="itemOf(arg).done && score(itemOf(arg).match!)" class="ml-auto shrink-0 tabular-nums">{{ score(itemOf(arg).match!) }}</span>
                  <span v-else-if="unavailableOf(itemOf(arg)).length" class="ml-auto inline-flex shrink-0 items-center gap-0.5 tabular-nums" aria-label="No disponibles"><Icon icon="ban" class="h-2.5 w-2.5" />{{ unavailableOf(itemOf(arg)).length }}</span>
                </template>
                <template v-else>
                  <span class="min-w-0 grow basis-8 truncate">{{ itemOf(arg).training!.title }}</span>
                  <span v-if="itemOf(arg).training!.mine?.injured" class="ml-0.5 text-danger" title="Estás lesionado: no entrenas">·</span>
                  <span v-else-if="itemOf(arg).training!.mine?.status === 'WillMiss'" class="ml-0.5 text-warning" title="Has avisado de que faltas">·</span>
                </template>
              </template>
            </template>
          </div>
        </template>
      </FullCalendar>
    </div>

    <!-- Leyenda: qué es cada cosa y qué está ya hecho -->
    <p class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
      <span class="inline-flex items-center gap-1.5"><span class="inline-flex h-3.5 w-5 items-center justify-center rounded border border-action bg-action text-white"><Icon icon="futbol" class="h-2 w-2" /></span>Partido (convocatoria)</span>
      <span class="inline-flex items-center gap-1.5"><span class="h-3.5 w-5 rounded border border-brand-500/40 bg-brand-500/10"></span>Entrenamiento (citación)</span>
      <span class="inline-flex items-center gap-1.5"><span class="inline-flex h-3.5 w-5 items-center justify-center rounded border border-dashed border-slate-300 bg-surface-2/70 text-slate-500"><Icon icon="check" class="h-2 w-2" /></span>Ya realizado</span>
      <span class="inline-flex items-center gap-1.5" title="En los partidos por jugar: sancionados (5.ª amarilla, expulsión o sanción del comité de competición) y lesionados"><Icon icon="ban" class="h-3 w-3 text-danger" />No disponibles</span>
      <span class="inline-flex items-center gap-1.5" title="Partidos jugados: verde si se ganó, amarillo si se empató y rojo si se perdió, con el marcador">
        <span class="inline-flex overflow-hidden rounded text-2xs font-bold leading-none">
          <span v-for="r in legendResults" :key="r" class="grid h-3.5 w-3.5 place-items-center" :class="resultStyle[r].solid">{{ outcomeLabels[r] }}</span>
        </span>
        Ganado, empatado o perdido
      </span>
      <span v-if="items.some((i) => i.match?.officialSheetProvisional)" class="inline-flex items-center gap-1.5" :title="sheetOpenHint"><Icon icon="hourglass-half" class="h-3 w-3 text-warning-strong" />{{ sheetOpenLabel }}</span>
      <span class="hidden items-center gap-1.5 sm:inline-flex"><Icon icon="calendar-day" class="h-3 w-3" />Pulsa el número de un día para verlo por horas</span>
    </p>
  </div>
</template>
