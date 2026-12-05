<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import DisciplineBadge from '@/components/squads/DisciplineBadge.vue';
import TeamName from '@/components/teams/TeamName.vue';
import GroundCard from '@/components/trainings/GroundCard.vue';
import InjuryNote from '@/components/trainings/InjuryNote.vue';
import SuspensionNote from '@/components/trainings/SuspensionNote.vue';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import InfoTip from '@/components/ui/InfoTip.vue';
import Spinner from '@/components/ui/Spinner.vue';
import { markCallUpsSeen } from '@/composables/useCallUpSeen';
import { usePlayerCallUps } from '@/composables/usePlayerCallUps';
import { useAlertsStore } from '@/stores/alerts';
import { useAuthStore } from '@/stores/auth';
import type { CallUpResponse, MyCallUpDto } from '@/types/api';
import { opponentOf } from '@/utils/crests';
import { warnedDiscipline } from '@/utils/discipline';
import { callUpResponseLabels, callUpResponseTone, formatKickoff } from '@/utils/format';

/**
 * Pestaña «Mis convocatorias» de la agenda del jugador: las convocatorias de partido, que el cuerpo técnico envía y el
 * jugador firma (o, si no va, se da por enterado). Solo partidos: a los entrenamientos se cita a toda la plantilla, no se
 * firman y están en el calendario, desde donde se avisa si no se puede ir.
 */
const auth = useAuthStore();
const alerts = useAlertsStore();
const squad = computed(() => auth.playerSquad);

const callUps = usePlayerCallUps();
const open = computed(() => (callUps.data.value ?? []).filter((c) => !c.closed));
// Abiertas aquí: el cuerpo técnico ve el doble check.
watch(open, (list) => markCallUpsSeen(list), { immediate: true });
const past = computed(() => (callUps.data.value ?? []).filter((c) => c.closed));

const busy = ref<string | null>(null);
const actionError = ref<string | null>(null);

async function respond(callUp: MyCallUpDto, response: CallUpResponse) {
  busy.value = callUp.callUpId;
  actionError.value = null;
  try {
    await api.trainings.respondCallUp(callUp.callUpId, response);
    await callUps.run();
    void alerts.load();
  } catch (e) {
    actionError.value = errorMessage(e);
  } finally {
    busy.value = null;
  }
}

const fixture = (c: MyCallUpDto) => (squad.value ? opponentOf(c.match, squad.value.teamId) : c.match.awayTeam);
</script>

<template>
  <div class="max-w-narrow">
    <Alert v-if="actionError" kind="error" class="mb-4">{{ actionError }}</Alert>
    <Alert v-if="callUps.error.value" kind="error" class="mb-4">{{ callUps.error.value }}</Alert>

    <h2 class="mb-3 flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-slate-500">
      Próximos partidos
      <InfoTip label="Qué son las convocatorias">
        Las convocatorias son solo de partidos: el cuerpo técnico envía la de cada partido y, si vas, la firmas; si no vas,
        te das por enterado. La campanita te avisa en cuanto la envían o la cambian. A los entrenamientos se cita a toda la
        plantilla y no se firman: están en el calendario, y desde allí avisas si no puedes ir.
      </InfoTip>
    </h2>
    <Spinner v-if="callUps.loading.value && !callUps.data.value" />
    <p v-else-if="open.length === 0" class="text-sm text-slate-500">No tienes convocatorias pendientes: cuando el cuerpo técnico envíe la del próximo partido, te avisará la campanita.</p>
    <ul v-else class="space-y-3">
      <li v-for="c in open" :key="c.callUpId" class="card" :class="c.mine.called ? 'border-brand-500/50' : ''">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="flex flex-wrap items-center gap-2 text-lg font-semibold text-slate-900">
              {{ c.mine.called ? 'Vas convocado' : 'No vas convocado' }}
              <Badge :tone="c.mine.called ? callUpResponseTone[c.mine.response] : c.mine.response === 'Acknowledged' ? 'slate' : 'amber'">
                {{ c.mine.called ? callUpResponseLabels[c.mine.response] : c.mine.response === 'Acknowledged' ? 'Enterado' : 'Sin firmar' }}
              </Badge>
            </p>
            <p class="text-sm text-slate-700">
              J{{ c.match.matchday }} · <TeamName prefix="vs" :name="fixture(c).name" :crest-url="fixture(c).crestUrl" :short-name="fixture(c).shortName" :team-id="fixture(c).id" /> · {{ formatKickoff(c.match.kickoffAt) }}
              <template v-if="c.match.venue"> · {{ c.match.venue }}</template>
            </p>
            <p v-if="c.mine.suspended" class="mt-1 text-sm text-slate-600">Estás sancionado para este partido: no puedes ir convocado.</p>
            <SuspensionNote v-if="c.mine.suspended" :suspension="c.mine.suspension" class="mt-1" />
            <p v-if="c.mine.injured && !c.mine.suspended" class="mt-1 text-sm text-slate-600">Estás lesionado el día del partido: no puedes ir convocado.</p>
            <InjuryNote v-if="c.mine.injured" :injury="c.mine.injury" class="mt-1" />
            <p v-if="!c.closed && c.mine.warned" class="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-warning">
              <DisciplineBadge :discipline="warnedDiscipline(c.mine)" />Llevas {{ c.mine.cycleYellows }} amarillas: con una más te pierdes el siguiente partido de liga.
            </p>
            <p v-if="c.mine.called && c.meetAt" class="text-sm text-slate-600">Cita: {{ formatKickoff(c.meetAt) }}.</p>
            <GroundCard v-if="c.mine.called && (c.meetGround || c.meetPlace)" :ground="c.meetGround" :place="c.meetPlace" compact class="mt-1.5" />
            <p v-if="c.notes" class="mt-1 whitespace-pre-line text-sm text-slate-600">{{ c.notes }}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button v-if="c.mine.called && c.mine.response !== 'Confirmed'" type="button" class="btn-primary btn-sm py-1.5" v-busy="busy === c.callUpId" :disabled="busy !== null" @click="respond(c, 'Confirmed')"><Icon icon="check" class="mr-1.5 h-3 w-3" />Firmar la convocatoria</button>
            <button v-else-if="!c.mine.called && c.mine.response !== 'Acknowledged'" type="button" class="btn-secondary btn-sm py-1.5" v-busy="busy === c.callUpId" :disabled="busy !== null" @click="respond(c, 'Acknowledged')">Enterado</button>
            <RouterLink :to="{ name: 'sheet', params: { squadId: c.squadId, matchId: c.match.id }, query: { tab: 'convocatoria' } }" class="btn-ghost btn-sm py-1.5">Ver la convocatoria</RouterLink>
          </div>
        </div>
        <p v-if="c.mine.called" class="mt-2 text-xs text-slate-500">Si no vas a poder ir, díselo a tu cuerpo técnico: la convocatoria la cambian ellos.</p>
      </li>
    </ul>
    <details v-if="past.length > 0" class="mt-3">
      <summary class="cursor-pointer text-sm text-slate-500">Partidos ya jugados ({{ past.length }})</summary>
      <ul class="mt-2 divide-y divide-line rounded-lg border border-line text-sm">
        <li v-for="c in past" :key="c.callUpId" class="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
          <span class="min-w-0">J{{ c.match.matchday }} · <TeamName prefix="vs" :name="fixture(c).name" :crest-url="fixture(c).crestUrl" :short-name="fixture(c).shortName" /> · {{ formatKickoff(c.match.kickoffAt) }}</span>
          <Badge :tone="c.mine.called ? callUpResponseTone[c.mine.response] : 'slate'">{{ c.mine.called ? `Convocado · ${callUpResponseLabels[c.mine.response]}` : 'No convocado' }}</Badge>
        </li>
      </ul>
    </details>
  </div>
</template>
