<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { teamStatsApi } from '@/api/teamStats';
import Alert from '@/components/ui/Alert.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import type { ChoiceOption } from '@/components/ui/choice';
import InfoTip from '@/components/ui/InfoTip.vue';
import SearchSelect, { type SelectOption } from '@/components/ui/SearchSelect.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import Spinner from '@/components/ui/Spinner.vue';
import { useAsync } from '@/composables/useAsync';
import { useSort } from '@/composables/useSort';
import type { MatchDto, SquadTeamStatsDto, TeamStatsAveragesDto } from '@/types/api';
import { formatNumber, formatPct } from '@/utils/format';
import TeamCrest from '@/components/teams/TeamCrest.vue';
import TeamName from '@/components/teams/TeamName.vue';
import { crestFor, opponentOf } from '@/utils/crests';
import { averageTeamStats, rivalsFaced } from '@/utils/teamStats';

/**
 * Datos del equipo en la temporada que apunta el cuerpo técnico: medias por partido frente a los rivales y, salvo en
 * modo compacto (previa), la tabla partido a partido. La comparación puede ser con la media de todos los rivales o con
 * uno solo: la media de los partidos contra él, la ida o la vuelta.
 */
const props = defineProps<{ squadId: string; teamId: string; compact?: boolean }>();

const { data, loading, error } = useAsync(() => teamStatsApi.season(props.squadId), { redirectOnError: false });

const averageRows: { label: string; mine: keyof TeamStatsAveragesDto; theirs: keyof TeamStatsAveragesDto; total?: boolean }[] = [
  { label: 'Córners', mine: 'cornersFor', theirs: 'cornersAgainst' },
  { label: 'Saques de banda', mine: 'throwInsFor', theirs: 'throwInsAgainst' },
  { label: 'Saques de puerta', mine: 'goalKicksFor', theirs: 'goalKicksAgainst' },
  { label: 'Tiros', mine: 'shotsFor', theirs: 'shotsAgainst' },
  { label: 'Tiros a puerta', mine: 'shotsOnTargetFor', theirs: 'shotsOnTargetAgainst' },
  { label: 'Fueras de juego', mine: 'offsidesFor', theirs: 'offsidesAgainst' },
  { label: 'Faltas (cometidas / recibidas)', mine: 'foulsCommitted', theirs: 'foulsReceived' },
  { label: 'Penaltis (total)', mine: 'penaltiesFor', theirs: 'penaltiesAgainst', total: true },
  { label: 'Goles a balón parado (total)', mine: 'setPieceGoalsFor', theirs: 'setPieceGoalsAgainst', total: true },
  { label: 'de ellos, de penalti (total)', mine: 'penaltyGoalsFor', theirs: 'penaltyGoalsAgainst', total: true },
];

/** Parte de cada lado sobre la suma de los dos (nunca se desborda); con los dos a 0 no se pinta ninguna. */
const share = (mine: number, theirs: number) => (mine + theirs > 0 ? (mine / (mine + theirs)) * 100 : 0);
const rivalShare = (mine: number, theirs: number) => (mine + theirs > 0 ? 100 - share(mine, theirs) : 0);

const venue = (match: MatchDto) => (match.homeTeam.id === props.teamId ? 'Casa' : 'Fuera');
const score = (match: MatchDto) => {
  if (match.homeGoals === null || match.awayGoals === null) return '—';
  return match.homeTeam.id === props.teamId ? `${match.homeGoals}-${match.awayGoals}` : `${match.awayGoals}-${match.homeGoals}`;
};

const averages = computed(() => data.value?.averages ?? null);
/** Tu equipo (nombre y escudo), sacado de cualquiera de sus partidos con datos. */
const ownTeam = computed(() => {
  const match = data.value?.matches[0]?.match;
  if (!match) return null;
  return match.homeTeam.id === props.teamId ? match.homeTeam : match.awayTeam;
});

type Row = SquadTeamStatsDto['matches'][number];
type SortKey = 'match' | 'result' | 'possession' | 'corners' | 'shots' | 'offsides' | 'fouls' | 'setPieces';
const rows = computed<Row[]>(() => data.value?.matches ?? []);

// Con quién se compara: la media de todos los rivales (ALL) o uno solo, y de ese, la media, la ida o la vuelta.
const ALL = 'all';
type Leg = 'average' | 'first' | 'second';
const compareWith = ref<string>(ALL);
const leg = ref<Leg>('average');
watch(compareWith, () => (leg.value = 'average'));

const matchesLabel = (count: number) => `${count} ${count === 1 ? 'partido' : 'partidos'}`;
const rivals = computed(() => rivalsFaced(rows.value, props.teamId));
const rival = computed(() => rivals.value.find((r) => r.team.id === compareWith.value) ?? null);
const rivalOptions = computed<SelectOption[]>(() => [
  { value: ALL, label: 'Media de sus rivales', hint: matchesLabel(rows.value.length) },
  ...rivals.value.map((r) => ({
    value: r.team.id,
    label: r.team.name,
    hint: matchesLabel(r.rows.length),
    crest: crestFor(r.team.crestUrl, r.team.id),
    group: 'Un rival',
  })),
]);
const legRow = computed(() => (leg.value === 'first' ? rival.value?.first : leg.value === 'second' ? rival.value?.second : null) ?? null);
const legOptions = computed<ChoiceOption<Leg>[]>(() => {
  const r = rival.value;
  return [
    { value: 'average', label: 'Media', title: r ? `Media de ${matchesLabel(r.rows.length)} contra este rival` : undefined },
    { value: 'first', label: 'Ida', disabled: !r?.first, title: r?.first ? `Jornada ${r.first.match.matchday}` : 'La ida no tiene datos apuntados' },
    { value: 'second', label: 'Vuelta', disabled: !r?.second, title: r?.second ? `Jornada ${r.second.match.matchday}` : 'La vuelta no tiene datos apuntados' },
  ];
});

/** Lo que pintan las barras: la media de la API, la de los partidos contra el rival elegido o los datos de un partido. */
const shown = computed<TeamStatsAveragesDto | null>(() => {
  if (!rival.value) return averages.value;
  if (legRow.value) return averageTeamStats([legRow.value.stats]);
  return averageTeamStats(rival.value.rows.map((r) => r.stats));
});
/** Encima del nombre del lado derecho: de qué es la cifra. */
const rivalCaption = computed(() => {
  if (!rival.value) return 'Media en contra';
  if (legRow.value) return `${leg.value === 'first' ? 'Ida' : 'Vuelta'} · J${legRow.value.match.matchday}`;
  return `Media · ${matchesLabel(rival.value.rows.length)}`;
});
/** Redondeada antes de restar, para que la de tu equipo y la del rival sumen siempre 100. */
const possession = computed(() => (shown.value?.possessionPct == null ? null : Math.round(shown.value.possessionPct)));
// En las columnas «a favor - en contra» se ordena por lo de tu equipo.
const getters: Record<SortKey, (row: Row) => number | null> = {
  match: (r) => new Date(r.match.kickoffAt).getTime(),
  result: (r) => {
    const { homeGoals, awayGoals } = r.match;
    if (homeGoals === null || awayGoals === null) return null;
    const diff = r.match.homeTeam.id === props.teamId ? homeGoals - awayGoals : awayGoals - homeGoals;
    return (diff > 0 ? 3 : diff === 0 ? 1 : 0) * 100 + diff;
  },
  possession: (r) => r.stats.possessionPct,
  corners: (r) => r.stats.cornersFor,
  shots: (r) => r.stats.shotsFor,
  offsides: (r) => r.stats.offsidesFor,
  fouls: (r) => r.stats.foulsCommitted,
  setPieces: (r) => r.stats.setPieceGoalsFor,
};
const { sorted, sortBy, state } = useSort<Row, SortKey>(rows, getters, 'match', { desc: false });
</script>

<template>
  <section class="card">
    <div class="mb-3">
      <h2 class="font-semibold text-slate-900">Datos del equipo</h2>
      <p class="text-xs text-slate-500">
        Media por partido de lo que apunta el cuerpo técnico en cada acta interna<template v-if="data"> · {{ data.matchesRecorded }} {{ data.matchesRecorded === 1 ? 'partido' : 'partidos' }} con datos</template>.
      </p>
    </div>

    <Spinner v-if="loading && !data" />
    <Alert v-else-if="error" kind="error">{{ error }}</Alert>
    <p v-else-if="!averages" class="text-sm text-slate-500">
      Todavía no hay datos del equipo: se apuntan en la pestaña «Acta interna» de cada partido disputado.
    </p>

    <template v-else>
      <!-- Con quién comparar: la media de todos los rivales o uno solo (su media, la ida o la vuelta). -->
      <!-- En estrecho, el desplegable arriba y «Media / Ida / Vuelta» debajo: en la misma fila el desplegable se aplasta;
           y si tampoco cabe junto a «Comparar con», baja a su propia línea. -->
      <div class="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
        <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 sm:w-96 sm:flex-nowrap">
          <span class="shrink-0 text-xs font-medium text-slate-600">Comparar con</span>
          <SearchSelect v-model="compareWith" class="min-w-36 flex-1" :options="rivalOptions" size="sm" aria-label="Comparar con" nowrap />
          <InfoTip label="Cómo se compara con un rival">
            Elige un rival para ver tus datos frente a los suyos: la media de los partidos contra él, la ida o la vuelta.
            Solo salen los rivales con datos apuntados en el acta interna. La ida y la vuelta van por el orden de las
            jornadas del calendario, aunque se jueguen en otro orden.
          </InfoTip>
        </div>
        <ChoiceToggle v-if="rival" v-model="leg" class="self-start" :options="legOptions" label="Qué partido contra este rival" size="xs" />
      </div>

      <!-- De quién es cada lado: tu equipo con su escudo a la izquierda y, a la derecha, sus rivales o el elegido. En lo
           más estrecho, sin escudos, para que los nombres no se partan letra a letra. -->
      <div class="mb-4 flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-3 py-2.5">
        <div class="flex min-w-0 items-center gap-2.5">
          <TeamCrest v-if="ownTeam" class="max-[359px]:hidden" :src="ownTeam.crestUrl" :name="ownTeam.name" :short-name="ownTeam.shortName" size="md" />
          <div class="min-w-0">
            <p class="flex items-center gap-1.5 whitespace-nowrap text-2xs font-semibold uppercase tracking-wide text-accent-400">
              <span class="h-2 w-2 shrink-0 rounded-full bg-accent-400" />Tu equipo
            </p>
            <p class="break-words text-sm font-semibold leading-snug text-slate-900">{{ ownTeam?.name ?? 'Tu equipo' }}</p>
          </div>
        </div>
        <span class="shrink-0 text-xs font-semibold text-slate-400">vs</span>
        <div class="flex min-w-0 items-center justify-end gap-2.5 text-right">
          <div class="min-w-0">
            <p class="flex items-center justify-end gap-1.5 whitespace-nowrap text-2xs font-semibold uppercase tracking-wide text-slate-500" data-test="rival-caption">
              {{ rivalCaption }}<span class="h-2 w-2 shrink-0 rounded-full bg-slate-400" />
            </p>
            <p class="break-words text-sm font-semibold leading-snug text-slate-900">{{ rival?.team.name ?? 'Sus rivales' }}</p>
            <p v-if="legRow" class="whitespace-nowrap text-xs text-slate-500">{{ venue(legRow.match) }} · {{ score(legRow.match) }}</p>
          </div>
          <TeamCrest v-if="rival" class="max-[359px]:hidden" :src="rival.team.crestUrl" :name="rival.team.name" :short-name="rival.team.shortName" size="md" />
          <span v-else class="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-3 text-slate-500 ring-1 ring-line max-[359px]:hidden">
            <Icon icon="users" class="text-sm" />
          </span>
        </div>
      </div>

      <div v-if="shown" class="space-y-3">
        <div v-if="shown.possessionPct !== null">
          <div class="mb-1 flex justify-between text-xs"><span class="font-semibold text-accent-400">{{ formatPct(possession) }}</span><span class="text-slate-600">{{ legRow ? 'Posesión' : 'Posesión media' }}</span><span class="font-semibold text-slate-500">{{ formatPct(possession === null ? null : 100 - possession) }}</span></div>
          <div class="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-surface-3">
            <div class="h-full bg-accent-400" :style="{ width: `${Math.min(100, Math.max(0, shown.possessionPct))}%` }" />
            <div class="h-full flex-1 bg-slate-400/70" />
          </div>
        </div>
        <div v-for="row in averageRows" :key="row.mine" :data-test="`stat-${row.mine}`">
          <div class="mb-1 flex justify-between text-xs">
            <span class="font-semibold tabular-nums text-accent-400">{{ row.total ? shown[row.mine] : formatNumber(shown[row.mine] as number, 1) }}</span>
            <span class="text-center text-slate-600">{{ legRow ? row.label.replace(' (total)', '') : row.label }}</span>
            <span class="font-semibold tabular-nums text-slate-500">{{ row.total ? shown[row.theirs] : formatNumber(shown[row.theirs] as number, 1) }}</span>
          </div>
          <div class="flex h-2 w-full justify-between gap-0.5 overflow-hidden rounded-full bg-surface-3">
            <div class="h-full bg-accent-400" :style="{ width: `${share(shown[row.mine] as number, shown[row.theirs] as number)}%` }" />
            <div class="h-full bg-slate-400/70" :style="{ width: `${rivalShare(shown[row.mine] as number, shown[row.theirs] as number)}%` }" />
          </div>
        </div>
      </div>

      <div v-if="!compact && data" class="mt-5 overflow-x-auto rounded-lg border border-slate-200">
        <table class="table-sticky min-w-full text-sm">
          <thead class="bg-slate-50 text-xs text-slate-500">
            <tr>
              <SortHeader class="px-3 py-2 text-left" label="Partido" title="Fecha del partido" v-bind="state('match')" @sort="sortBy('match')" />
              <SortHeader class="px-2 py-2 text-center" label="Res." title="Resultado (tu equipo primero)" v-bind="state('result')" @sort="sortBy('result')" />
              <SortHeader class="px-2 py-2 text-center" label="Pos." title="Posesión de tu equipo" v-bind="state('possession')" @sort="sortBy('possession')" />
              <SortHeader class="px-2 py-2 text-center" label="Córners" title="Córners a favor - en contra" v-bind="state('corners')" @sort="sortBy('corners')" />
              <SortHeader class="px-2 py-2 text-center" label="Tiros" title="Tiros (a puerta) a favor - en contra" v-bind="state('shots')" @sort="sortBy('shots')" />
              <SortHeader class="col-md px-2 py-2 text-center" label="FdJ" title="Fueras de juego tuyos - del rival" v-bind="state('offsides')" @sort="sortBy('offsides')" />
              <SortHeader class="col-md px-2 py-2 text-center" label="Faltas" title="Faltas cometidas - recibidas" v-bind="state('fouls')" @sort="sortBy('fouls')" />
              <SortHeader class="col-sm px-2 py-2 text-center" label="B. parado" title="Goles a balón parado a favor - en contra" v-bind="state('setPieces')" @sort="sortBy('setPieces')" />
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="row in sorted" :key="row.match.id">
              <td class="px-3 py-2 lg:whitespace-nowrap">
                <span class="text-xs text-slate-400">J{{ row.match.matchday }} · {{ venue(row.match) }}</span>
                <TeamName
                  class="ml-1 font-medium text-slate-800"
                  :name="opponentOf(row.match, teamId).name"
                  :crest-url="opponentOf(row.match, teamId).crestUrl"
                  :short-name="opponentOf(row.match, teamId).shortName"
                />
              </td>
              <td class="px-2 py-2 text-center tabular-nums">{{ score(row.match) }}</td>
              <td class="px-2 py-2 text-center tabular-nums">{{ formatPct(row.stats.possessionPct) }}</td>
              <td class="px-2 py-2 text-center tabular-nums">{{ row.stats.cornersFor }}-{{ row.stats.cornersAgainst }}</td>
              <td class="px-2 py-2 text-center tabular-nums">{{ row.stats.shotsFor }} ({{ row.stats.shotsOnTargetFor }})-{{ row.stats.shotsAgainst }} ({{ row.stats.shotsOnTargetAgainst }})</td>
              <td class="col-md px-2 py-2 text-center tabular-nums">{{ row.stats.offsidesFor }}-{{ row.stats.offsidesAgainst }}</td>
              <td class="col-md px-2 py-2 text-center tabular-nums">{{ row.stats.foulsCommitted }}-{{ row.stats.foulsReceived }}</td>
              <td class="col-sm px-2 py-2 text-center tabular-nums">{{ row.stats.setPieceGoalsFor }}-{{ row.stats.setPieceGoalsAgainst }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </section>
</template>
