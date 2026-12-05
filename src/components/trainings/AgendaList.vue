<script setup lang="ts">
import MatchResultPill from '@/components/matches/MatchResultPill.vue';
import { outcomeFor, resultStyle } from '@/components/matches/matchResult';
import Badge from '@/components/ui/Badge.vue';
import SheetOpenBadge from '@/components/sheet/SheetOpenBadge.vue';
import TeamName from '@/components/teams/TeamName.vue';
import { callUpClosed, callUpDueLabel } from '@/components/trainings/callUpState';
import { unavailableOf, unavailableReason, unavailableSummary } from '@/components/trainings/unavailable';
import type { TrainingSummaryDto } from '@/types/api';
import type { AgendaCalendarItem } from '@/types/clubAgenda';
import { opponentOf } from '@/utils/crests';
import { callUpResponseLabels, callUpResponseTone, formatDayHeading, formatDurationMinutes, formatTime, toDateKey } from '@/utils/format';

/**
 * La agenda de la plantilla en lista: entrenamientos y partidos juntos, por orden de fecha. El partido va con balón y
 * borde azul, y enlaza a su convocatoria (una pestaña de la página del partido); el entrenamiento, con silbato, y se
 * abre donde diga el padre. Lo ya realizado va atenuado con un check; el partido jugado, con el color de su resultado
 * (verde, amarillo o rojo) y el marcador. El partido que está por jugar dice quién no puede jugarlo (sancionados y
 * lesionados). En el panel de inicio se usa en versión compacta (una línea por elemento).
 *
 * En la agenda del club junta varias plantillas: cada elemento trae su equipo (`team`), que sale encima con su escudo y
 * decide el rival, el resultado y la plantilla a la que enlaza.
 */
const props = withDefaults(
  defineProps<{
    items: AgendaCalendarItem[];
    /** Plantilla y equipo de los elementos que no traen los suyos. */
    squadId?: string;
    teamId?: string;
    canManage?: boolean;
    /** Quien mira solo consulta (el club): ve el mismo estado, pero el aviso no le pide preparar nada. */
    readonly?: boolean;
    compact?: boolean;
  }>(),
  { squadId: '', teamId: '', canManage: false, readonly: false, compact: false },
);
const emit = defineEmits<{ training: [session: TrainingSummaryDto] }>();

const today = toDateKey(new Date());
const tomorrow = (() => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return toDateKey(d);
})();

function day(at: string) {
  const key = toDateKey(new Date(at));
  if (key === today) return 'Hoy';
  if (key === tomorrow) return 'Mañana';
  return formatDayHeading(at);
}

const score = (item: AgendaCalendarItem) =>
  item.match && item.match.homeGoals !== null && item.match.awayGoals !== null ? `${item.match.homeGoals}-${item.match.awayGoals}` : null;
const teamOf = (item: AgendaCalendarItem) => item.team?.teamId ?? props.teamId;
const squadOf = (item: AgendaCalendarItem) => item.team?.squadId ?? props.squadId;
const rival = (item: AgendaCalendarItem) => opponentOf(item.match!, teamOf(item));
const result = (item: AgendaCalendarItem) => (item.kind === 'Match' && item.done ? outcomeFor(item.match!, teamOf(item)) : null);

function matchCard(item: AgendaCalendarItem) {
  const r = result(item);
  if (r) return props.compact ? '' : `${resultStyle[r].bar} border-l-4`;
  if (!item.done) return '';
  return props.compact ? 'opacity-60' : 'border-dashed border-l-slate-500 bg-surface-2/60 opacity-70';
}
const key = (item: AgendaCalendarItem) => `${item.team?.teamId ?? ''}${item.kind === 'Match' ? `m:${item.match!.id}` : `t:${item.training!.id}`}`;
// La convocatoria se cierra al empezar el partido: si no se llegó a enviar, ya no la habrá.
const closedWithout = (item: AgendaCalendarItem) => callUpClosed(item.match!) && item.callUp?.status !== 'Published';
// La del próximo partido, mientras no esté enviada, es la que hay que hacer: en ámbar para quien la prepara.
const due = (item: AgendaCalendarItem) => props.canManage && !!item.isNext && item.callUp?.status !== 'Published';
const dueLabel = (item: AgendaCalendarItem) => callUpDueLabel(item.callUp?.status, props.readonly);
</script>

<template>
  <ul :class="compact ? 'divide-y divide-line' : 'space-y-2'">
    <li v-for="item in items" :key="key(item)">
      <!-- Partido: a su página, en la pestaña de la convocatoria -->
      <RouterLink
        v-if="item.kind === 'Match'"
        :to="{ name: 'sheet', params: { squadId: squadOf(item), matchId: item.match!.id }, query: { tab: 'convocatoria' } }"
        class="flex items-start gap-3 transition"
        :class="[compact ? 'rounded-lg px-1 py-2 hover:bg-surface-2' : `card border-l-4 p-3 hover:border-brand-400/60 sm:p-3 ${result(item) ? '' : 'border-l-brand-500'}`, matchCard(item)]"
      >
        <span
          class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
          :class="result(item) ? resultStyle[result(item)!].soft : item.done ? 'bg-surface-2 text-slate-500' : 'bg-action text-white'"
        >
          <Icon :icon="item.done ? 'circle-check' : 'futbol'" class="h-3.5 w-3.5" />
        </span>
        <span class="min-w-0 flex-1">
          <!-- El rival baja de línea entero si no cabe junto a «Partido · J13»: sin flex-wrap, la fila no deja estrechar la
               tarjeta del inicio y en un móvil estrecho saca la página de la pantalla. -->
          <TeamName v-if="item.team" class="mb-0.5 text-xs font-semibold text-slate-600" :name="item.team.name" :team-id="item.team.teamId" :crest-url="item.team.crestUrl" :short-name="item.team.shortName" />
          <span class="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5 font-medium" :class="item.done ? 'text-slate-500' : 'text-slate-900'">
            <span class="shrink-0">Partido · J{{ item.match!.matchday }}</span>
            <TeamName class="min-w-0" prefix="vs" :name="rival(item).name" :crest-url="rival(item).crestUrl" :short-name="rival(item).shortName" />
          </span>
          <span class="block text-xs text-slate-500">{{ day(item.startsAt) }} · {{ formatTime(item.startsAt) }}<template v-if="item.match!.venue && !compact"> · {{ item.match!.venue }}</template></span>
          <span class="mt-1 flex flex-wrap gap-1 text-xs">
            <MatchResultPill v-if="result(item)" :match="item.match!" :team-id="teamOf(item)" />
            <template v-else-if="item.done">
              <Badge tone="slate">Ya realizado<template v-if="score(item)"> · {{ score(item) }}</template></Badge>
            </template>
            <Badge v-else-if="closedWithout(item)" tone="slate"><Icon icon="lock" class="mr-1 h-2.5 w-2.5" />Sin convocatoria</Badge>
            <Badge v-else-if="due(item)" tone="amber" :title="readonly ? 'Es el próximo partido y su cuerpo técnico aún no ha enviado la convocatoria' : 'Es el próximo partido: prepara la convocatoria y envíala'">
              <Icon icon="triangle-exclamation" class="mr-1 h-2.5 w-2.5" />{{ dueLabel(item) }}
            </Badge>
            <Badge v-else-if="!item.callUp" tone="slate">{{ canManage ? 'Convocatoria sin preparar' : 'Convocatoria sin enviar' }}</Badge>
            <Badge v-else-if="item.callUp.status === 'Draft'" tone="amber">Convocatoria en borrador</Badge>
            <template v-else>
              <Badge tone="green">{{ item.callUp.counts.called }} convocados</Badge>
              <Badge v-if="canManage" :tone="item.callUp.counts.seen >= item.callUp.counts.sent ? 'green' : 'slate'">
                <Icon icon="check-double" class="mr-1 h-3 w-3" :class="item.callUp.counts.seen > 0 ? 'text-success' : ''" />{{ item.callUp.counts.seen }}/{{ item.callUp.counts.sent }} vistas
              </Badge>
              <Badge v-if="canManage && item.callUp.counts.pending && !compact" tone="amber">{{ item.callUp.counts.pending }} sin firmar</Badge>
              <Badge v-if="item.callUp.mine" :tone="item.callUp.mine.called ? callUpResponseTone[item.callUp.mine.response] : 'slate'">
                {{ item.callUp.mine.called ? `Vas · ${callUpResponseLabels[item.callUp.mine.response]}` : 'No vas' }}
              </Badge>
            </template>
            <!-- El acta oficial que el árbitro aún no ha cerrado: se quita sola en cuanto la cierra. -->
            <SheetOpenBadge v-if="item.match!.officialSheetProvisional" />
            <Badge v-if="compact && unavailableOf(item).length" tone="red" :title="unavailableSummary(unavailableOf(item))">
              <Icon icon="ban" class="mr-1 h-2.5 w-2.5" />{{ unavailableOf(item).length }} no {{ unavailableOf(item).length === 1 ? 'disponible' : 'disponibles' }}
            </Badge>
          </span>
          <!-- Quién no puede jugarlo: sancionados (5.ª amarilla, expulsión o lo que ponga el comité) y lesionados -->
          <span v-if="!compact && unavailableOf(item).length" class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
            <span class="inline-flex items-center font-semibold text-danger"><Icon icon="ban" class="mr-1 h-3 w-3" />No disponibles</span>
            <span v-for="u in unavailableOf(item)" :key="u.squadPlayerId" class="text-slate-700">{{ u.playerName }} <span class="text-slate-500">({{ unavailableReason(u) }})</span></span>
          </span>
        </span>
      </RouterLink>

      <!-- Entrenamiento: lo abre el padre -->
      <button
        v-else
        type="button"
        class="flex w-full items-start gap-3 text-left transition"
        :class="[
          compact ? 'rounded-lg px-1 py-2 hover:bg-surface-2' : 'card border-l-4 border-l-accent-400 p-3 hover:border-brand-400/60 sm:p-3',
          item.done ? (compact ? 'opacity-60' : 'border-dashed border-l-slate-500 bg-surface-2/60 opacity-70') : '',
        ]"
        @click="emit('training', item.training!)"
      >
        <span class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full" :class="item.done ? 'bg-surface-2 text-slate-500' : 'bg-accent-400/15 text-accent-400'">
          <Icon :icon="item.done ? 'circle-check' : 'calendar-check'" class="h-3.5 w-3.5" />
        </span>
        <span class="min-w-0 flex-1">
          <TeamName v-if="item.team" class="mb-0.5 text-xs font-semibold text-slate-600" :name="item.team.name" :team-id="item.team.teamId" :crest-url="item.team.crestUrl" :short-name="item.team.shortName" />
          <span class="block break-words font-medium" :class="item.done ? 'text-slate-500' : 'text-slate-900'">Entrenamiento · {{ item.training!.title }}</span>
          <span class="block text-xs text-slate-500">
            {{ day(item.startsAt) }} · {{ formatTime(item.startsAt) }} · {{ formatDurationMinutes(item.training!.durationMinutes) }}
            <template v-if="item.training!.location && !compact"> · {{ item.training!.location }}</template>
          </span>
          <span v-if="!compact || item.done || item.training!.counts.willMiss || item.training!.counts.injured || item.training!.mine?.status === 'WillMiss' || item.training!.mine?.injured || item.training!.mine?.respondedAt" class="mt-1 flex flex-wrap gap-1 text-xs">
            <Badge v-if="item.done" tone="slate">Ya realizado</Badge>
            <Badge v-if="!compact" tone="slate">{{ item.training!.itemsCount }} ejercicios</Badge>
            <Badge v-if="item.done && item.training!.counts.attended" tone="green">{{ item.training!.counts.attended }} vinieron</Badge>
            <Badge v-else-if="!item.done && item.training!.counts.willMiss" tone="amber">{{ item.training!.counts.willMiss }} faltan</Badge>
            <Badge v-if="item.training!.counts.injured && !item.training!.mine" tone="slate" title="No entrenan: no cuentan como faltas">{{ item.training!.counts.injured }} {{ item.training!.counts.injured === 1 ? 'lesionado' : 'lesionados' }}</Badge>
            <Badge v-if="item.training!.mine?.injured" tone="red">Estás lesionado</Badge>
            <Badge v-else-if="item.training!.mine?.status === 'WillMiss'" tone="amber">Has avisado</Badge>
            <Badge v-else-if="!item.done && item.training!.mine?.respondedAt" tone="green">Has confirmado</Badge>
          </span>
        </span>
      </button>
    </li>
  </ul>
</template>
