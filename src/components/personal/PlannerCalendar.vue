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
import { trainingKindStyle } from '@/components/trainings/trainingKinds';
import ResponsiveTabs from '@/components/ui/ResponsiveTabs.vue';
import type { PlannedSessionDto } from '@/types/api';
import { formatDurationMinutes, formatTime, toDateKey } from '@/utils/format';

/**
 * Calendario de la planificación del técnico (FullCalendar con el tema de la agenda de la plantilla): sus sesiones con
 * el color de su tipo, sin partidos, sin jugadores y sin asistencia. Lo ya pasado se atenúa. El padre carga las sesiones
 * del rango que se ve (`range`) y decide qué pasa al pulsar un hueco o una sesión.
 */
const props = withDefaults(defineProps<{ sessions: PlannedSessionDto[]; selectedId?: string | null }>(), { selectedId: null });
const emit = defineEmits<{
  select: [session: PlannedSessionDto];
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

// La misma vista que la agenda de la plantilla: se recuerda en el dispositivo; sin elegir, el mes o, en el móvil, la lista.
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
const endOf = (s: PlannedSessionDto) => new Date(new Date(s.startsAt).getTime() + s.durationMinutes * 60_000);
const isPast = (s: PlannedSessionDto) => endOf(s).getTime() < Date.now();
const plainTitle = (s: PlannedSessionDto) => `${s.title} · ${s.kindLabel} · ${formatTime(s.startsAt)} · ${formatDurationMinutes(s.durationMinutes)}`;

const events = computed<EventInput[]>(() =>
  props.sessions.map((s) => ({ id: s.id, title: plainTitle(s), start: new Date(s.startsAt), end: endOf(s), extendedProps: { session: s } })),
);

// De 9 a 22 como poco, ampliadas si alguna sesión empieza antes o acaba después.
const hours = computed(() => {
  let min = 9;
  let max = 22;
  for (const s of props.sessions) {
    const start = new Date(s.startsAt);
    const end = endOf(s);
    min = Math.min(min, start.getHours());
    max = Math.max(max, end.getDate() !== start.getDate() ? 24 : end.getHours() + (end.getMinutes() ? 1 : 0));
  }
  return { min: `${pad(min)}:00:00`, max: `${pad(max)}:00:00`, slots: (max - min) * 2 };
});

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
  emit('select', info.event.extendedProps.session as PlannedSessionDto);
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
  noEventsText: 'Nada planificado en estos días.',
  events: events.value,
  datesSet: onDatesSet,
  eventClick: onEventClick,
  dateClick: onDateClick,
}));

const pastClass = 'border-dashed border-slate-300 bg-surface-2/70 text-slate-500';
const sessionOf = (arg: { event: { extendedProps: Record<string, unknown> } }) => arg.event.extendedProps.session as PlannedSessionDto;
const chipClass = (s: PlannedSessionDto) => (isPast(s) ? pastClass : trainingKindStyle[s.kind].chip);
const isSelected = (s: PlannedSessionDto) => s.id === props.selectedId;
const endTime = (s: PlannedSessionDto) => formatTime(endOf(s).toISOString());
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
          <div v-if="arg.view.type === 'listWeek'" class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1" :title="arg.event.title">
            <span class="w-full shrink-0 text-xs font-semibold tabular-nums text-slate-500 sm:w-24">{{ formatTime(sessionOf(arg).startsAt) }} – {{ endTime(sessionOf(arg)) }}</span>
            <span class="inline-flex min-w-0 items-center gap-2">
              <span class="h-2.5 w-2.5 shrink-0 rounded-full border-2" :class="isPast(sessionOf(arg)) ? 'border-slate-300' : trainingKindStyle[sessionOf(arg).kind].dot" />
              <span class="font-medium" :class="isPast(sessionOf(arg)) ? 'text-slate-500' : 'text-slate-900'">{{ sessionOf(arg).title }}</span>
            </span>
            <span class="text-xs text-slate-500">
              {{ sessionOf(arg).kindLabel }} · {{ formatDurationMinutes(sessionOf(arg).durationMinutes) }}<template v-if="sessionOf(arg).items.length"> · {{ sessionOf(arg).items.length }} ejercicios</template><template v-if="sessionOf(arg).location"> · {{ sessionOf(arg).location }}</template>
            </span>
          </div>

          <div
            v-else-if="arg.view.type.startsWith('timeGrid')"
            class="flex h-full w-full min-w-0 flex-col overflow-hidden rounded-md border px-1.5 py-1 text-left text-xs leading-tight transition hover:brightness-105 [&>*]:shrink-0"
            :class="[chipClass(sessionOf(arg)), isPast(sessionOf(arg)) ? '' : `border-l-4 ${trainingKindStyle[sessionOf(arg).kind].bar}`, isSelected(sessionOf(arg)) ? 'ring-2 ring-brand-400' : '']"
            :title="arg.event.title"
          >
            <span class="flex min-w-0 items-center gap-1 tabular-nums">
              <span class="shrink-0 opacity-90">{{ formatTime(sessionOf(arg).startsAt) }}<template v-if="!arg.isShort"> – {{ endTime(sessionOf(arg)) }}</template></span>
              <span v-if="arg.isShort" class="truncate font-semibold">{{ sessionOf(arg).title }}</span>
            </span>
            <template v-if="!arg.isShort">
              <span class="truncate font-semibold">{{ sessionOf(arg).title }}</span>
              <span class="truncate opacity-80">{{ sessionOf(arg).kindLabel }}<template v-if="sessionOf(arg).location"> · {{ sessionOf(arg).location }}</template></span>
              <span v-if="sessionOf(arg).items.length" class="mt-auto opacity-90">{{ sessionOf(arg).items.length }} ejercicios</span>
            </template>
          </div>

          <div
            v-else
            class="flex w-full min-w-0 items-center gap-1 rounded border py-0.5 text-left font-medium leading-tight transition hover:brightness-105"
            :class="[chipClass(sessionOf(arg)), isSelected(sessionOf(arg)) ? 'ring-2 ring-brand-400' : '', arg.isNarrow ? 'justify-center px-0 text-2xs' : 'px-1 text-xs']"
            :title="arg.event.title"
          >
            <span class="shrink-0 tabular-nums">{{ formatTime(sessionOf(arg).startsAt) }}</span>
            <span v-if="!arg.isNarrow" class="truncate">{{ sessionOf(arg).title }}</span>
          </div>
        </template>
      </FullCalendar>
    </div>

    <p class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
      <span class="inline-flex items-center gap-1.5"><span class="h-3.5 w-5 rounded border border-brand-500/40 bg-brand-500/10"></span>Sesión planificada (el color, su tipo)</span>
      <span class="inline-flex items-center gap-1.5"><span class="h-3.5 w-5 rounded border border-dashed border-slate-300 bg-surface-2/70"></span>Ya pasada</span>
      <span class="hidden items-center gap-1.5 sm:inline-flex"><Icon icon="calendar-day" class="h-3 w-3" />Pulsa un hueco para planificar ahí</span>
    </p>
  </div>
</template>
