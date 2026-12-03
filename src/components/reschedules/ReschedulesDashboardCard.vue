<script setup lang="ts">
import { computed, onMounted, shallowRef } from 'vue';
import { api } from '@/api';
import Badge from '@/components/ui/Badge.vue';
import InfoTip from '@/components/ui/InfoTip.vue';
import TeamCrest from '@/components/teams/TeamCrest.vue';
import type { MyReschedulesDto, RescheduleSummaryDto } from '@/types/reschedules';
import { formatKickoff } from '@/utils/format';
import { rescheduleStatusLabels, rescheduleStatusTone } from './reschedule';

/**
 * Cambios de horario en el panel del club o del técnico: los abiertos (primero los que esperan su respuesta) y los cerrados
 * en los últimos días. Sin ninguno, la tarjeta no sale.
 */
const mine = shallowRef<MyReschedulesDto | null>(null);

onMounted(async () => {
  try {
    mine.value = await api.reschedules.mine(true);
  } catch {
    // Sin licencia o sin conexión: el panel sigue sin esta tarjeta.
  }
});

const items = computed(() => mine.value?.items ?? []);
const rival = (item: RescheduleSummaryDto) => (item.match.homeTeam.id === item.myTeamId ? item.match.awayTeam : item.match.homeTeam);

function state(item: RescheduleSummaryDto): string {
  switch (item.status) {
    case 'Negotiating':
      return item.awaitingMe
        ? `Te toca contestar: propone el ${item.proposedKickoffAt ? formatKickoff(item.proposedKickoffAt) : '—'}`
        : `Esperando a ${item.otherTeamName}: propuesta del ${item.proposedKickoffAt ? formatKickoff(item.proposedKickoffAt) : '—'}`;
    case 'Agreed':
      return `Acordado el ${item.agreedKickoffAt ? formatKickoff(item.agreedKickoffAt) : '—'} · ${item.federationSentAt ? 'en la federación' : 'falta presentarlo en la federación'}`;
    case 'Applied':
      return `La federación lo ha puesto el ${item.agreedKickoffAt ? formatKickoff(item.agreedKickoffAt) : '—'}`;
    default:
      return `Con ${item.otherTeamName}`;
  }
}

const needsMe = (item: RescheduleSummaryDto) => item.awaitingMe || (item.status === 'Agreed' && !item.federationSentAt);
</script>

<template>
  <section v-if="items.length > 0" class="card">
    <div class="flex flex-wrap items-center gap-2">
      <h2 class="flex items-center gap-2 font-semibold text-slate-900">
        <Icon icon="clock-rotate-left" class="h-4 w-4 text-accent-400" />Cambios de horario
        <span v-if="mine?.awaitingMe" class="rounded-full bg-warning/15 px-2 py-0.5 text-xs font-semibold text-warning-strong">{{ mine.awaitingMe }}</span>
      </h2>
      <InfoTip label="Qué son los cambios de horario">
        Las solicitudes para jugar un partido en otra fecha y hora, entre tu equipo y el rival: las abiertas y las cerradas en los
        últimos días. Cada una se contesta en la pestaña «Cambio de horario» de su partido; con acuerdo, se manda a la federación.
      </InfoTip>
    </div>

    <ul class="mt-3 space-y-2">
      <li v-for="item in items" :key="item.id">
        <RouterLink
          :to="{ name: 'match', params: { matchId: item.match.id }, query: { tab: 'horario' } }"
          class="flex items-start gap-3 rounded-lg border px-3 py-2.5 hover:border-brand-400"
          :class="needsMe(item) ? 'border-warning-line bg-warning-soft' : 'border-line bg-surface'"
        >
          <TeamCrest :src="rival(item).crestUrl" :name="rival(item).name" size="sm" />
          <span class="min-w-0 flex-1">
            <span class="flex flex-wrap items-center gap-2">
              <span class="min-w-0 break-words text-sm font-medium text-slate-900">{{ item.match.homeTeam.name }} – {{ item.match.awayTeam.name }}</span>
              <Badge :tone="rescheduleStatusTone[item.status]">{{ rescheduleStatusLabels[item.status] }}</Badge>
            </span>
            <span class="mt-0.5 block text-xs text-slate-500">J{{ item.match.matchday }} · ahora {{ formatKickoff(item.match.kickoffAt) }}</span>
            <span class="mt-1 block text-xs" :class="needsMe(item) ? 'font-medium text-warning-strong' : 'text-slate-600'">{{ state(item) }}</span>
          </span>
          <Icon icon="chevron-right" class="mt-1 h-3 w-3 shrink-0 text-slate-400" />
        </RouterLink>
      </li>
    </ul>
  </section>
</template>
