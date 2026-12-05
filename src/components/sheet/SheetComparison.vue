<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import OfficialSheetPanel from '@/components/sheet/OfficialSheetPanel.vue';
import SheetOpenBadge from '@/components/sheet/SheetOpenBadge.vue';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import type { ChoiceOption } from '@/components/ui/choice';
import CardMarks from '@/components/sheet/CardMarks.vue';
import StarterMark from '@/components/sheet/StarterMark.vue';
import GoalMarks from '@/components/sheet/GoalMarks.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import Spinner from '@/components/ui/Spinner.vue';
import { useSort, type SortValue } from '@/composables/useSort';
import type { SheetComparisonDto, SheetComparisonRowDto } from '@/types/api';
import { positionShortLabels, sheetFieldLabels, sheetPersonName } from '@/utils/format';
import PlayerName from '@/components/players/PlayerName.vue';

const props = defineProps<{ squadId: string; matchId: string }>();

const data = shallowRef<SheetComparisonDto | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);

let reloadAfterFlight = false;
let disposed = false;
async function load() {
  if (disposed) return;
  if (loading.value) { reloadAfterFlight = true; return; }
  loading.value = true;
  error.value = null;
  const { squadId, matchId } = props;
  try {
    const result = await api.squads.compareSheet(squadId, matchId);
    if (!disposed && props.squadId === squadId && props.matchId === matchId) data.value = result;
  } catch (e) {
    if (!disposed && props.squadId === squadId && props.matchId === matchId) error.value = errorMessage(e);
  } finally {
    loading.value = false;
    if (!disposed && reloadAfterFlight) { reloadAfterFlight = false; void load(); }
  }
}

onBeforeUnmount(() => { disposed = true; });
watch(() => [props.squadId, props.matchId], () => { data.value = null; void load(); }, { immediate: true });

// El panel hijo consulta la copia guardada mientras se completa la descarga y avisa para recalcular la comparación.

const available = computed(() => data.value?.official.status === 'Available');
/** Publicada pero sin cerrar por el árbitro: sin minutos, goles ni tarjetas todavía no hay con qué comparar. */
const open = computed(() => data.value?.official.status === 'Provisional');
const filter = ref<'all' | 'differences'>('all');
const filterOptions: ChoiceOption<'all' | 'differences'>[] = [
  { value: 'all', label: 'Todos' },
  { value: 'differences', label: 'Solo discrepancias' },
];

const rows = computed<SheetComparisonRowDto[]>(() => {
  const all = data.value?.rows ?? [];
  const relevant = all.filter((r) => r.coach || r.official);
  return filter.value === 'differences' ? relevant.filter((r) => r.differences.length > 0) : relevant;
});

type CompareSortKey =
  | 'player' | 'differences'
  | 'coachPlayed' | 'coachStarted' | 'coachMinutes' | 'coachGoals' | 'coachCards'
  | 'officialPlayed' | 'officialStarted' | 'officialMinutes' | 'officialGoals' | 'officialCards';
const compareGetters: Record<CompareSortKey, (row: SheetComparisonRowDto) => SortValue> = {
  player: (r) => r.player.fullName,
  differences: (r) => r.differences.length,
  coachPlayed: (r) => (r.coach ? Number(r.coach.minutesPlayed > 0) : null),
  coachStarted: (r) => (r.coach ? Number(r.coach.started) : null),
  coachMinutes: (r) => r.coach?.minutesPlayed ?? null,
  coachGoals: (r) => r.coach?.goals ?? null,
  coachCards: (r) => (r.coach ? (r.coach.redCard ? 10 : 0) + r.coach.yellowCards : null),
  officialPlayed: (r) => (r.official ? Number(r.official.played) : null),
  officialStarted: (r) => (r.official ? Number(r.official.started) : null),
  officialMinutes: (r) => (r.official?.played ? r.official.minutesPlayed : null),
  officialGoals: (r) => (r.official ? r.official.goals + r.official.penaltyGoals : null),
  officialCards: (r) => (r.official ? (r.official.redCard ? 10 : 0) + r.official.yellowCards : null),
};
const { sorted, sortBy, state } = useSort<SheetComparisonRowDto, CompareSortKey>(rows, compareGetters, 'player', {
  desc: false,
  ascendingFirst: ['player'],
});

const hasDifference = (row: SheetComparisonRowDto, field: string) => row.differences.some((d) => d.field === field);
const cell = (row: SheetComparisonRowDto, field: string) => (hasDifference(row, field) ? 'bg-danger-soft text-danger font-semibold' : '');
const yes = (value: boolean) => (value ? 'sí' : 'no');
</script>

<template>
  <Spinner v-if="loading && !data" />
  <Alert v-else-if="error" kind="error">{{ error }}</Alert>

  <template v-else-if="data">
    <section class="card mb-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <h2 class="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-slate-900">Acta interna frente al acta oficial<SheetOpenBadge v-if="open" long /></h2>
          <p class="text-xs text-slate-500">
            <template v-if="available">
              {{ data.summary.coachLines }} líneas del cuerpo técnico · {{ data.summary.officialLines }} convocados en el acta oficial ·
              {{ data.summary.matched }} emparejados ·
              <strong :class="data.summary.differences > 0 ? 'text-danger' : 'text-success'">
                {{ data.summary.differences === 0 ? 'sin discrepancias' : `${data.summary.differences} ${data.summary.differences === 1 ? 'discrepancia' : 'discrepancias'}` }}
              </strong>
            </template>
            <template v-else-if="open">
              El árbitro aún no ha cerrado el acta oficial: en cuanto la cierre, con sus minutos, goles y tarjetas, se compara con la tuya jugador a jugador.
            </template>
            <template v-else>Cuando se publique el acta pública se compara con la tuya jugador a jugador.</template>
          </p>
        </div>
        <ChoiceToggle v-if="available" v-model="filter" :options="filterOptions" label="Filtro" size="xs" />
      </div>

      <template v-if="available">
        <p v-if="rows.length === 0" class="mt-4 text-sm text-slate-500">
          {{ filter === 'differences' ? 'No hay discrepancias entre las dos actas.' : 'Ninguna de las dos actas tiene líneas.' }}
        </p>
        <div v-else class="mt-4 overflow-x-auto">
          <table class="table-sticky min-w-full text-sm">
            <thead class="text-xs text-slate-500">
              <tr>
                <SortHeader class="py-2 pr-3 text-left" rowspan="2" label="Jugador" v-bind="state('player')" @sort="sortBy('player')" />
                <th class="border-l border-slate-200 px-2 py-1 text-center uppercase tracking-wide text-sky-700" colspan="5">Acta interna</th>
                <th class="border-l border-slate-200 px-2 py-1 text-center uppercase tracking-wide text-amber-700" colspan="5">Acta oficial</th>
                <SortHeader class="border-l border-slate-200 px-2 py-1 text-left" rowspan="2" label="Discrepancias" title="Número de discrepancias" v-bind="state('differences')" @sort="sortBy('differences')" />
              </tr>
              <tr>
                <SortHeader class="border-l border-slate-200 px-2 py-1 text-center" label="Jugó" title="Jugó (acta interna)" v-bind="state('coachPlayed')" @sort="sortBy('coachPlayed')" />
                <SortHeader class="px-2 py-1 text-center" label="Tit" title="Titular (acta interna)" v-bind="state('coachStarted')" @sort="sortBy('coachStarted')" />
                <SortHeader class="px-2 py-1 text-center" label="Min" title="Minutos (acta interna)" v-bind="state('coachMinutes')" @sort="sortBy('coachMinutes')" />
                <SortHeader class="px-2 py-1 text-center" label="G" title="Goles (acta interna)" v-bind="state('coachGoals')" @sort="sortBy('coachGoals')" />
                <SortHeader class="px-2 py-1 text-center" label="TA/TR" title="Tarjetas, la roja pesa más (acta interna)" v-bind="state('coachCards')" @sort="sortBy('coachCards')" />
                <SortHeader class="border-l border-slate-200 px-2 py-1 text-center" label="Jugó" title="Jugó (acta oficial)" v-bind="state('officialPlayed')" @sort="sortBy('officialPlayed')" />
                <SortHeader class="px-2 py-1 text-center" label="Tit" title="Titular (acta oficial)" v-bind="state('officialStarted')" @sort="sortBy('officialStarted')" />
                <SortHeader class="px-2 py-1 text-center" label="Min" title="Minutos (acta oficial)" v-bind="state('officialMinutes')" @sort="sortBy('officialMinutes')" />
                <SortHeader class="px-2 py-1 text-center" label="G" title="Goles (acta oficial)" v-bind="state('officialGoals')" @sort="sortBy('officialGoals')" />
                <SortHeader class="px-2 py-1 text-center" label="TA/TR" title="Tarjetas, la roja pesa más (acta oficial)" v-bind="state('officialCards')" @sort="sortBy('officialCards')" />
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="row in sorted" :key="row.player.id" :class="row.differences.length > 0 ? '' : 'text-slate-600'">
                <td class="py-2 pr-3 lg:whitespace-nowrap">
                  <PlayerName :name="row.player.fullName" :photo-url="row.player.photoUrl" class="font-medium text-slate-800" />
                  <span v-if="row.player.position" class="ml-1 text-xs text-slate-400">{{ positionShortLabels[row.player.position] }}</span>
                  <p v-if="row.official" class="text-xs text-slate-400">en el acta: {{ row.official.fullName }}</p>
                </td>

                <template v-if="row.coach">
                  <td class="border-l border-slate-200 px-2 py-2 text-center" :class="cell(row, 'played')">{{ yes(row.coach.minutesPlayed > 0) }}</td>
                  <td class="px-2 py-2 text-center" :class="cell(row, 'started')"><StarterMark :started="row.coach.started" :played="row.coach.minutesPlayed > 0" /></td>
                  <td class="px-2 py-2 text-center tabular-nums" :class="cell(row, 'minutes')">{{ row.coach.minutesPlayed }}</td>
                  <td class="px-2 py-2 text-center" :class="cell(row, 'goals')"><GoalMarks :goals="row.coach.goals" /></td>
                  <td class="px-2 py-2 text-center" :class="hasDifference(row, 'yellowCards') || hasDifference(row, 'redCard') ? cell(row, 'yellowCards') || cell(row, 'redCard') : ''"><CardMarks :yellow-cards="row.coach.yellowCards" :red-card="row.coach.redCard" /></td>
                </template>
                <td v-else class="border-l border-slate-200 px-2 py-2 text-center text-xs text-slate-400" colspan="5" :class="cell(row, 'played')">sin línea</td>

                <template v-if="row.official">
                  <td class="border-l border-slate-200 px-2 py-2 text-center" :class="cell(row, 'played')">{{ yes(row.official.played) }}</td>
                  <td class="px-2 py-2 text-center" :class="cell(row, 'started')"><StarterMark :started="row.official.started" :played="row.official.played" /></td>
                  <td class="px-2 py-2 text-center tabular-nums" :class="cell(row, 'minutes')">{{ row.official.played ? row.official.minutesPlayed : '—' }}</td>
                  <td class="px-2 py-2 text-center" :class="cell(row, 'goals')"><GoalMarks :goals="row.official.goals" :penalty-goals="row.official.penaltyGoals" /></td>
                  <td class="px-2 py-2 text-center" :class="hasDifference(row, 'yellowCards') || hasDifference(row, 'redCard') ? cell(row, 'yellowCards') || cell(row, 'redCard') : ''"><CardMarks :yellow-cards="row.official.yellowCards" :red-card="row.official.redCard" /></td>
                </template>
                <td v-else class="border-l border-slate-200 px-2 py-2 text-center text-xs text-slate-400" colspan="5" :class="cell(row, 'played')">no convocado</td>

                <td class="border-l border-slate-200 px-2 py-2">
                  <span v-if="row.differences.length === 0" class="text-xs text-success">✓ coincide</span>
                  <ul v-else class="space-y-0.5 text-xs text-danger">
                    <li v-for="difference in row.differences" :key="difference.field">
                      <strong>{{ sheetFieldLabels[difference.field] }}:</strong> tú {{ difference.coach ?? '—' }} · acta pública {{ difference.official ?? '—' }}
                    </li>
                  </ul>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="data.unmatchedOfficial.length > 0" class="mt-4 rounded-lg border border-warning-line bg-warning-soft p-3 text-sm text-warning-strong">
          <p class="font-medium">En el acta oficial pero sin ficha en la plantilla ({{ data.unmatchedOfficial.length }})</p>
          <p class="text-xs text-warning">Añade la ficha (o corrige el nombre) para que se empareje la próxima vez.</p>
          <ul class="mt-2 flex flex-wrap gap-2">
            <li v-for="line in data.unmatchedOfficial" :key="line.id" class="max-w-full">
              <Badge :tone="line.played ? 'amber' : 'slate'" class="max-w-full">
                <PlayerName :name="sheetPersonName(line.fullName)" :title="`En el acta: ${line.fullName}`" /><template v-if="line.played"> · {{ line.minutesPlayed }}'</template>
              </Badge>
            </li>
          </ul>
        </div>

        <p class="mt-3 text-xs text-slate-500">
          Las líneas se emparejan por nombre (la federación escribe «APELLIDOS, NOMBRE») y por dorsal.
          Se comparan presencia, titularidad, minutos, goles y tarjetas; el acta oficial no recoge asistencias, tiros ni paradas.
        </p>
      </template>
    </section>

    <OfficialSheetPanel :match-id="matchId" :sheet="data.official" :match="data.match" :highlight-team-id="data.squad.teamId" :squad-id="squadId" @refreshed="load()" />
  </template>
</template>
