<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import SearchSelect from '@/components/ui/SearchSelect.vue';
import Spinner from '@/components/ui/Spinner.vue';
import SheetOpenBadge from '@/components/sheet/SheetOpenBadge.vue';
import type { CompetitionMatchdayDto, MatchDto } from '@/types/api';
import { awaitingResultHint, formatDayHeading, formatDayRange, formatTime, localDayKey, matchDisplayLabels, matchDisplayStatus } from '@/utils/format';
import TeamCrest from '@/components/teams/TeamCrest.vue';

const props = defineProps<{
  competitionId: string;
  /** Equipos a resaltar (los del usuario). */
  highlightTeamIds?: string[];
}>();

const data = shallowRef<CompetitionMatchdayDto | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);

/** null = la jornada en curso según la API. */
const requested = ref<number | null>(null);

// Solo cuenta la última petición: pasando jornadas deprisa o cambiando de liga, una respuesta vieja no pisa la actual.
let latest = 0;
async function load() {
  const ticket = ++latest;
  loading.value = true;
  error.value = null;
  try {
    const result = await api.competitions.matchday(props.competitionId, requested.value);
    if (ticket === latest) data.value = result;
  } catch (e) {
    if (ticket === latest) error.value = errorMessage(e);
  } finally {
    if (ticket === latest) loading.value = false;
  }
}

watch(
  () => props.competitionId,
  () => {
    requested.value = null;
    void load();
  },
  { immediate: true },
);

const matchdays = computed(() => data.value?.matchdays ?? []);
const current = computed(() => data.value?.currentMatchday ?? null);
const selected = computed(() => data.value?.matchday ?? null);
const summary = computed(() => matchdays.value.find((m) => m.number === selected.value) ?? null);
const index = computed(() => matchdays.value.findIndex((m) => m.number === selected.value));

function go(number: number | null) {
  if (number === null || number === selected.value) return;
  requested.value = number;
  void load();
}

const previous = computed(() => (index.value > 0 ? matchdays.value[index.value - 1]?.number ?? null : null));
const next = computed(() =>
  index.value >= 0 && index.value < matchdays.value.length - 1 ? matchdays.value[index.value + 1]?.number ?? null : null,
);

/**
 * Estado de la jornada mostrada respecto a hoy. Pendientes son solo los partidos por jugar (con la hora por llegar o
 * aplazados); los que ya pasaron de hora sin resultado están jugados y solo les falta el resultado.
 */
const state = computed<{ label: string; tone: 'green' | 'blue' | 'slate' | 'amber' } | null>(() => {
  const s = summary.value;
  if (!s) return null;
  const statuses = (data.value?.matches ?? []).map((m) => matchDisplayStatus(m));
  const pending = statuses.filter((st) => st === 'Scheduled' || st === 'Postponed').length;
  const awaiting = statuses.filter((st) => st === 'AwaitingResult' || st === 'InProgress').length;
  if (pending === 0 && awaiting === 0) return { label: 'Disputada', tone: 'slate' };
  if (s.number === current.value) {
    return s.played > 0 || new Date(s.startsAt) <= new Date()
      ? { label: 'Jornada en curso', tone: 'green' }
      : { label: 'Próxima jornada', tone: 'blue' };
  }
  if (current.value !== null && s.number < current.value) {
    return pending > 0 ? { label: 'Con partidos pendientes', tone: 'amber' } : { label: 'Faltan resultados', tone: 'slate' };
  }
  return null;
});

/** Partidos agrupados por día (hora local). */
const days = computed(() => {
  const groups = new Map<string, { heading: string; matches: MatchDto[] }>();
  for (const match of data.value?.matches ?? []) {
    const key = localDayKey(match.kickoffAt);
    if (!groups.has(key)) groups.set(key, { heading: formatDayHeading(match.kickoffAt), matches: [] });
    groups.get(key)!.matches.push(match);
  }
  return [...groups.values()];
});

const matchdayOptions = computed(() =>
  matchdays.value.map((m) => ({
    value: m.number,
    label: `Jornada ${m.number}`,
    hint: `${formatDayRange(m.startsAt, m.endsAt)}${m.number === current.value ? ' · actual' : ''}`,
  })),
);

const isMine = (teamId: string) => !!props.highlightTeamIds?.includes(teamId);
const isHighlighted = (match: MatchDto) => isMine(match.homeTeam.id) || isMine(match.awayTeam.id);

const hasScore = (match: MatchDto) => match.status === 'Played' && match.homeGoals !== null && match.awayGoals !== null;
</script>

<template>
  <section class="card">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <!-- Navegación de jornadas: anterior · jornada con fechas y estado · siguiente -->
      <!-- En el móvil, a todo el ancho y con las flechas fijas (44 px): el nombre de la jornada es el que se estrecha. -->
      <div class="flex w-full items-stretch overflow-hidden rounded-xl border border-line bg-surface shadow-sm sm:inline-flex sm:w-auto">
        <button
          type="button"
          class="flex w-11 shrink-0 items-center justify-center text-slate-500 transition hover:bg-brand-500/10 hover:text-brand-500 disabled:cursor-not-allowed disabled:opacity-30"
          :disabled="previous === null || loading"
          aria-label="Jornada anterior"
          @click="go(previous)"
        >
          <Icon icon="chevron-left" class="h-4 w-4" />
        </button>
        <div class="min-w-0 flex-1 border-x border-line px-2 py-1.5 text-center sm:min-w-44 sm:px-4">
          <p class="font-display text-lg font-bold uppercase leading-tight text-slate-900 sm:text-xl">
            {{ selected !== null ? `Jornada ${selected}` : 'Jornadas' }}
          </p>
          <p class="text-xs text-slate-500">
            <span v-if="summary">{{ formatDayRange(summary.startsAt, summary.endsAt) }}</span>
            <Badge v-if="state" :tone="state.tone" class="ml-1 align-middle">{{ state.label }}</Badge>
          </p>
        </div>
        <button
          type="button"
          class="flex w-11 shrink-0 items-center justify-center text-slate-500 transition hover:bg-brand-500/10 hover:text-brand-500 disabled:cursor-not-allowed disabled:opacity-30"
          :disabled="next === null || loading"
          aria-label="Jornada siguiente"
          @click="go(next)"
        >
          <Icon icon="chevron-right" class="h-4 w-4" />
        </button>
      </div>

      <!-- En el móvil va en su propia línea, a todo el ancho de la tarjeta: nunca más ancho que ella. -->
      <div class="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
        <button
          v-if="current !== null && selected !== current"
          type="button"
          class="btn-secondary btn-sm py-1.5"
          v-busy="loading" :disabled="loading"
          @click="go(current)"
        >
          <Icon icon="calendar-check" class="mr-1.5 h-3.5 w-3.5" />Jornada actual ({{ current }})
        </button>
        <SearchSelect
          v-if="matchdays.length > 0"
          class="w-full sm:w-64"
          size="sm"
          aria-label="Elegir jornada"
          :model-value="selected"
          :options="matchdayOptions"
          :disabled="loading"
          searchable
          @update:model-value="go($event === null ? null : Number($event))"
        />
      </div>
    </div>

    <Spinner v-if="loading && !data" />
    <Alert v-else-if="error" kind="error" class="mt-4">{{ error }}</Alert>
    <div v-else-if="data && data.matchdays.length === 0" class="mt-4 flex items-start gap-3 rounded-lg border border-line bg-surface-2 px-4 py-3 text-sm text-slate-600">
      <Icon icon="calendar-check" class="mt-0.5 h-4 w-4 shrink-0 text-accent-400" />
      <span>{{ data.notice ?? 'Todavía no hay partidos de esta temporada.' }}</span>
    </div>
    <p v-else-if="data && data.matches.length === 0" class="mt-4 text-sm text-slate-500">No hay partidos en esta jornada.</p>

    <div v-else-if="data" class="mt-4 space-y-4" :class="loading ? 'opacity-60' : ''">
      <div v-for="day in days" :key="day.heading">
        <h3 class="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{{ day.heading }}</h3>
        <ul class="divide-y divide-slate-100 rounded-lg border border-slate-200">
          <!-- La fila mira su propio ancho (@container): en el móvil o en la columna junto a la clasificación, un equipo por
               línea con su marcador a la derecha, como en las apps de resultados; con sitio, frente a frente. -->
          <li v-for="match in day.matches" :key="match.id" class="@container">
            <RouterLink
              :to="{ name: 'match', params: { matchId: match.id } }"
              class="block px-3 py-2 text-sm hover:bg-slate-50"
              :class="isHighlighted(match) ? 'my-club-row font-semibold' : ''"
            >
              <!-- Muy estrecha (< 18rem), el estado va en su propia línea encima: los nombres se quedan con toda la fila y
                   ninguna palabra tiene que partirse. -->
              <span class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 @2xs:grid-cols-[minmax(3.25rem,max-content)_minmax(0,1fr)_auto] @md:hidden">
                <span class="col-span-2 text-xs @2xs:col-span-1 @2xs:row-span-2 @2xs:text-center">
                  <span v-if="hasScore(match)" class="text-slate-500">Final</span>
                  <span v-else-if="matchDisplayStatus(match) === 'Scheduled'" class="text-sm tabular-nums text-slate-600">{{ formatTime(match.kickoffAt) }}</span>
                  <Badge v-else-if="matchDisplayStatus(match) === 'AwaitingResult'" tone="slate" :title="awaitingResultHint">{{ matchDisplayLabels.AwaitingResult }}</Badge>
                  <Badge v-else tone="amber">{{ matchDisplayLabels[matchDisplayStatus(match)] }}</Badge>
                </span>
                <span class="flex min-w-0 items-center gap-2" :class="isMine(match.homeTeam.id) ? 'text-accent-400' : 'text-slate-800'" :title="match.homeTeam.name">
                  <TeamCrest :src="match.homeTeam.crestUrl" :name="match.homeTeam.name" :short-name="match.homeTeam.shortName" size="xs" />
                  <span class="min-w-0 break-words">{{ match.homeTeam.name }}</span>
                </span>
                <span class="min-w-5 text-right font-semibold tabular-nums text-slate-900">{{ hasScore(match) ? match.homeGoals : '' }}</span>
                <span class="flex min-w-0 items-center gap-2" :class="isMine(match.awayTeam.id) ? 'text-accent-400' : 'text-slate-800'" :title="match.awayTeam.name">
                  <TeamCrest :src="match.awayTeam.crestUrl" :name="match.awayTeam.name" :short-name="match.awayTeam.shortName" size="xs" />
                  <span class="min-w-0 break-words">{{ match.awayTeam.name }}</span>
                </span>
                <span class="min-w-5 text-right font-semibold tabular-nums text-slate-900">{{ hasScore(match) ? match.awayGoals : '' }}</span>
              </span>

              <span class="hidden grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 @md:grid">
                <span class="flex min-w-0 items-center justify-end gap-1.5 text-right" :class="isMine(match.homeTeam.id) ? 'text-accent-400' : 'text-slate-800'" :title="match.homeTeam.name">
                  <span class="min-w-0 break-words">{{ match.homeTeam.name }}</span>
                  <TeamCrest :src="match.homeTeam.crestUrl" :name="match.homeTeam.name" :short-name="match.homeTeam.shortName" size="xs" />
                </span>
                <span class="min-w-16 text-center">
                  <span v-if="hasScore(match)" class="rounded bg-action px-2 py-0.5 font-semibold tabular-nums text-white">
                    {{ match.homeGoals }} - {{ match.awayGoals }}
                  </span>
                  <span v-else-if="matchDisplayStatus(match) === 'Scheduled'" class="tabular-nums text-slate-600">{{ formatTime(match.kickoffAt) }}</span>
                  <Badge v-else-if="matchDisplayStatus(match) === 'AwaitingResult'" tone="slate" :title="awaitingResultHint">{{ matchDisplayLabels.AwaitingResult }}</Badge>
                  <Badge v-else tone="amber">{{ matchDisplayLabels[matchDisplayStatus(match)] }}</Badge>
                </span>
                <span class="flex min-w-0 items-center gap-1.5" :class="isMine(match.awayTeam.id) ? 'text-accent-400' : 'text-slate-800'" :title="match.awayTeam.name">
                  <TeamCrest :src="match.awayTeam.crestUrl" :name="match.awayTeam.name" :short-name="match.awayTeam.shortName" size="xs" />
                  <span class="min-w-0 break-words">{{ match.awayTeam.name }}</span>
                </span>
              </span>

              <span v-if="match.venue" class="mt-1 block break-words text-xs font-normal text-slate-400 @2xs:pl-[4rem] @md:mt-0.5 @md:pl-0 @md:text-center">{{ match.venue }}</span>
              <!-- El acta oficial publicada que el árbitro aún no ha cerrado: se quita sola en cuanto la cierra. -->
              <span v-if="match.officialSheetProvisional" class="mt-1 block font-normal @2xs:pl-[4rem] @md:pl-0 @md:text-center"><SheetOpenBadge /></span>
            </RouterLink>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
