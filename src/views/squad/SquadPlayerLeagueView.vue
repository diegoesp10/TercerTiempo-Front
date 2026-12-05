<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { api } from '@/api';
import { leagueRadarOption, type LeagueRadarEntry } from '@/charts/options';
import AppChart from '@/components/charts/AppChart.vue';
import ChartCard from '@/components/charts/ChartCard.vue';
import PositionSummaryPicker from '@/components/players/PositionSummaryPicker.vue';
import TeamCrest from '@/components/teams/TeamCrest.vue';
import Alert from '@/components/ui/Alert.vue';
import FitBox from '@/components/ui/FitBox.vue';
import Spinner from '@/components/ui/Spinner.vue';
import { useAsync } from '@/composables/useAsync';
import { useBackFallback } from '@/composables/useBackFallback';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';
import type { LeagueMetricDto, LeagueMetricUnit, LeaguePeerDto, Position } from '@/types/api';
import { formatNumber } from '@/utils/format';

const props = defineProps<{ squadId: string; squadPlayerId: string }>();
const settings = useSettingsStore();
const auth = useAuthStore();

// Hasta tres a la vez en el radar y en la tabla: con más, el radar ya no se lee.
const MAX_PEERS = 3;

// El puesto con el que se compara: el suyo al llegar (lo decide la API) u otro que elija quien mira.
const chosen = ref<Position | null>(null);
const { data, loading, error, run } = useAsync(() => api.squads.leagueComparison(props.squadId, props.squadPlayerId, chosen.value));
useBackFallback(() => ({ to: { name: 'squad-player', params: { squadId: props.squadId, squadPlayerId: props.squadPlayerId } }, label: 'Volver a su ficha' }));

const selected = ref<string[]>([]);
watch(() => props.squadPlayerId, () => {
  chosen.value = null;
  selected.value = [];
  void run();
});

const comparedAs = computed<Position | null>({
  get: () => chosen.value ?? data.value?.comparedAs ?? null,
  set: (value) => {
    if (value === comparedAs.value) return;
    chosen.value = value;
    selected.value = [];
    void run();
  },
});

const isMe = computed(() => auth.playerSquad?.squadPlayerId === props.squadPlayerId);
const plural: Record<Position, string> = { Goalkeeper: 'porteros', Defender: 'defensas', Midfielder: 'centrocampistas', Forward: 'delanteros' };
const who = computed(() => (data.value?.comparedAs ? plural[data.value.comparedAs] : 'jugadores'));
const ownPosition = computed(() => data.value?.comparedAs === data.value?.position);

function show(value: number | null, unit: LeagueMetricUnit): string {
  if (value === null) return '—';
  switch (unit) {
    case 'percent':
      return `${formatNumber(value, 1)} %`;
    case 'rating':
      return formatNumber(value, 1);
    case 'minutes':
      return `${formatNumber(value, 0)}'`;
    default:
      return formatNumber(value, 2);
  }
}

// En el radar, todo menos los minutos: es cuánto juega, no cómo.
const radarMetrics = computed(() => data.value?.metrics.filter((m) => m.unit !== 'minutes') ?? []);
const peers = computed(() => data.value?.peers ?? []);
const chosenPeers = computed(() => selected.value.map((id) => peers.value.find((p) => p.squadPlayerId === id)).filter((p): p is LeaguePeerDto => !!p));
const valueOf = (peer: LeaguePeerDto, key: string) => peer.values.find((v) => v.key === key) ?? null;

const radar = computed(() => {
  if (!data.value || radarMetrics.value.length < 3) return null;
  const metrics = radarMetrics.value;
  const entries: LeagueRadarEntry[] = [
    { name: data.value.playerName, percentiles: metrics.map((m) => m.percentile), values: metrics.map((m) => show(m.value, m.unit)) },
    ...chosenPeers.value.map((p) => ({
      name: p.name,
      percentiles: metrics.map((m) => valueOf(p, m.key)?.percentile ?? null),
      values: metrics.map((m) => show(valueOf(p, m.key)?.value ?? null, m.unit)),
    })),
    { name: `Mitad de los ${who.value} (P50)`, percentiles: metrics.map(() => 50), values: metrics.map((m) => `media ${show(m.average, m.unit)}`), reference: true },
  ];
  return leagueRadarOption(metrics.map((m) => m.label), entries, settings.resolvedTheme);
});

const peerGroups = computed(() => [
  { title: 'De su plantilla', peers: peers.value.filter((p) => p.sameSquad) },
  { title: 'Del resto de la liga', peers: peers.value.filter((p) => !p.sameSquad) },
].filter((g) => g.peers.length > 0));

const isSelected = (peer: LeaguePeerDto) => selected.value.includes(peer.squadPlayerId);
function toggle(peer: LeaguePeerDto) {
  if (isSelected(peer)) selected.value = selected.value.filter((id) => id !== peer.squadPlayerId);
  else if (selected.value.length < MAX_PEERS) selected.value = [...selected.value, peer.squadPlayerId];
}

// En la tabla uno a uno, el mejor de cada fila en negrita (el que menos, en los goles encajados).
function bestOf(metric: LeagueMetricDto): number | null {
  const values = [metric.value, ...chosenPeers.value.map((p) => valueOf(p, metric.key)?.value ?? null)].filter((v): v is number => v !== null);
  // Si todos tienen lo mismo (los tres a 0 asistencias), nadie destaca.
  if (values.length < 2 || Math.min(...values) === Math.max(...values)) return null;
  return metric.lowerIsBetter ? Math.min(...values) : Math.max(...values);
}
const isBest = (metric: LeagueMetricDto, value: number | null) => value !== null && value === bestOf(metric);
</script>

<template>
  <Spinner v-if="loading && !data" />
  <Alert v-else-if="error" kind="error">{{ error }}</Alert>

  <template v-else-if="data">
    <section class="card mb-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h1 class="break-words text-xl font-bold text-slate-900">{{ data.playerName }} en la liga</h1>
          <p class="text-sm text-slate-500">{{ data.squad.competitionName }} · {{ data.squad.seasonLabel }}</p>
        </div>
        <RouterLink :to="{ name: 'squad-player', params: { squadId, squadPlayerId } }" class="btn-secondary">{{ isMe ? 'Mi ficha' : 'Su ficha' }}</RouterLink>
      </div>
      <PositionSummaryPicker v-model="comparedAs" class="mt-4" label="Comparar como" :own="data.position" :you="isMe" />
      <p class="mt-3 text-sm text-slate-600">
        Entre <strong class="tabular-nums">{{ data.playersCompared }}</strong> {{ who }} con {{ data.minMinutes }}' o más de
        <strong class="tabular-nums">{{ data.squadsCompared }}</strong> {{ data.squadsCompared === 1 ? 'plantilla' : 'plantillas' }}: la suya y las de la
        liga abiertas a solicitudes. De las demás plantillas solo se nombra a quien ha hecho público su perfil; el resto cuenta solo
        en las medias.
        <template v-if="!ownPosition && data.position"> Lo ves como si jugara de {{ plural[data.comparedAs!].slice(0, -1) }}: sus números, frente a los de ese puesto.</template>
      </p>
      <Alert v-if="data.minutes < data.minMinutes" kind="warning" class="mt-3">
        {{ data.minutes ? `Lleva ${data.minutes}' en las actas internas de esta temporada` : 'Aún no tiene minutos en las actas internas de esta temporada' }}:
        la comparativa sale de ellas (no del acta oficial) y, con menos de {{ data.minMinutes }}', sus números por 90' cambian mucho de
        un partido a otro y no entra en las medias.
      </Alert>
      <Alert v-if="data.playersCompared < 2" kind="info" class="mt-3">
        Aún no hay bastantes {{ who }} con minutos en las plantillas de la liga para sacar percentiles. Se irán llenando con las actas internas de cada jornada.
      </Alert>
    </section>

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <ChartCard title="Percentil en cada cifra" :subtitle="`Más hacia fuera, mejor que más ${who} de la liga (P75 = mejor que el 75 %). La línea discontinua es la mitad de la tabla.`">
        <AppChart v-if="radar" :option="radar" :height="420" :label="`Radar de ${data.playerName} frente a los ${who} de la liga`" />
        <p v-else class="text-sm text-slate-500">Hacen falta al menos tres cifras con datos para el radar.</p>
      </ChartCard>

      <section class="card">
        <h2 class="font-semibold text-slate-900">Cifra a cifra</h2>
        <p class="text-xs text-slate-500">Su valor, su puesto entre los {{ who }} con dato y la media y el mejor de la liga.</p>
        <ul class="mt-2 divide-y divide-slate-100">
          <li v-for="m in data.metrics" :key="m.key" class="py-3">
            <div class="flex items-baseline justify-between gap-3">
              <span class="min-w-0 break-words text-sm text-slate-700">
                {{ m.label }}<span v-if="m.lowerIsBetter" class="text-xs text-slate-500"> · cuantos menos, mejor</span>
              </span>
              <span class="font-figures font-semibold tabular-nums text-slate-900">{{ show(m.value, m.unit) }}</span>
            </div>
            <div class="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200" role="img" :aria-label="m.percentile === null ? 'Sin percentil' : `Percentil ${Math.round(m.percentile)}`">
              <div class="h-full rounded-full bg-success transition-all" :style="{ width: `${m.percentile ?? 0}%` }" />
            </div>
            <p class="mt-1 flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-xs text-slate-500">
              <span>
                <template v-if="m.rank">{{ m.rank }}.º de {{ m.ranked }}</template><template v-else>Sin dato</template>
                <template v-if="m.percentile !== null"> · P{{ Math.round(m.percentile) }}</template>
              </span>
              <span>Media {{ show(m.average, m.unit) }} · Mejor {{ show(m.best, m.unit) }}</span>
            </p>
          </li>
        </ul>
      </section>
    </div>

    <section class="card mt-6">
      <h2 class="font-semibold text-slate-900">Uno a uno</h2>
      <p class="text-xs text-slate-500">
        Elige hasta {{ MAX_PEERS }} para verlos en el radar y en la tabla. Salen sus compañeros de puesto y, de las plantillas de la liga
        abiertas a solicitudes, los {{ who }} que han hecho público su perfil.
      </p>
      <p v-if="peers.length === 0" class="mt-3 text-sm text-slate-500">Aún no hay {{ who }} con quien compararlo uno a uno.</p>

      <div v-for="group in peerGroups" :key="group.title" class="mt-4">
        <h3 class="font-display text-2xs font-semibold uppercase tracking-[0.14em] text-slate-500">{{ group.title }}</h3>
        <ul class="mt-2 flex flex-wrap gap-2">
          <li v-for="p in group.peers" :key="p.squadPlayerId" class="min-w-0">
            <button
              type="button"
              class="flex min-w-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-left text-sm disabled:cursor-not-allowed disabled:opacity-50"
              :class="isSelected(p) ? 'border-brand-500 bg-brand-500/10 text-slate-900' : 'border-line text-slate-700 hover:border-brand-400'"
              :aria-pressed="isSelected(p)"
              :disabled="!isSelected(p) && selected.length >= MAX_PEERS"
              :title="`${p.name} · ${p.teamName} · ${p.matches} partidos, ${p.minutes}'`"
              @click="toggle(p)"
            >
              <TeamCrest v-if="!p.sameSquad" :src="p.teamCrestUrl" :name="p.teamName" size="xs" />
              <span class="min-w-0 break-words">{{ p.name }}</span>
              <span class="shrink-0 text-xs tabular-nums text-slate-500">{{ p.minutes }}'</span>
            </button>
          </li>
        </ul>
      </div>

      <!-- En ancho, una columna por jugador; si no cabe, cada cifra es un bloque con los valores debajo. -->
      <FitBox v-if="chosenPeers.length" :steps="[[], ['stacked']]" class="group/league mt-5 overflow-x-hidden data-[stacked]:overflow-x-auto">
        <table class="min-w-full text-sm group-data-[stacked]/league:block">
          <thead class="text-xs uppercase tracking-wide text-slate-500 group-data-[stacked]/league:hidden">
            <tr>
              <th class="py-2 pr-3 text-left font-semibold">Cifra</th>
              <th class="px-2 py-2 text-right font-semibold normal-case">{{ data.playerName }}</th>
              <th v-for="p in chosenPeers" :key="p.squadPlayerId" class="px-2 py-2 text-right font-semibold normal-case">
                {{ p.name }}<span class="block text-2xs font-normal text-slate-500">{{ p.teamShortName || p.teamName }}</span>
              </th>
              <th class="py-2 pl-2 text-right font-semibold">Media</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 group-data-[stacked]/league:block">
            <tr
              v-for="m in data.metrics"
              :key="m.key"
              class="group-data-[stacked]/league:flex group-data-[stacked]/league:flex-wrap group-data-[stacked]/league:gap-x-4 group-data-[stacked]/league:gap-y-1 group-data-[stacked]/league:py-3"
            >
              <td class="py-2 pr-3 text-slate-700 group-data-[stacked]/league:basis-full group-data-[stacked]/league:p-0 group-data-[stacked]/league:font-medium">{{ m.label }}</td>
              <td class="px-2 py-2 text-right tabular-nums group-data-[stacked]/league:p-0" :class="isBest(m, m.value) ? 'font-bold text-slate-900' : 'text-slate-700'">
                <span class="hidden text-xs font-normal text-slate-500 group-data-[stacked]/league:inline">{{ data.playerName }}: </span>{{ show(m.value, m.unit) }}
              </td>
              <td
                v-for="p in chosenPeers"
                :key="p.squadPlayerId"
                class="px-2 py-2 text-right tabular-nums group-data-[stacked]/league:p-0"
                :class="isBest(m, valueOf(p, m.key)?.value ?? null) ? 'font-bold text-slate-900' : 'text-slate-700'"
              >
                <span class="hidden text-xs font-normal text-slate-500 group-data-[stacked]/league:inline">{{ p.name }}: </span>{{ show(valueOf(p, m.key)?.value ?? null, m.unit) }}
              </td>
              <td class="py-2 pl-2 text-right tabular-nums text-slate-500 group-data-[stacked]/league:p-0">
                <span class="hidden text-xs group-data-[stacked]/league:inline">Media: </span>{{ show(m.average, m.unit) }}
              </td>
            </tr>
          </tbody>
        </table>
      </FitBox>
    </section>
  </template>
</template>
