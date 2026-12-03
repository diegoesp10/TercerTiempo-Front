<script setup lang="ts">
import { computed } from 'vue';
import type { MatchDto } from '@/types/api';
import type { RescheduleEntryDto } from '@/types/reschedules';
import { formatKickoff } from '@/utils/format';
import { isSystemEntry, rescheduleAuthor, rescheduleEntryIcon, rescheduleEntryText } from './reschedule';

/**
 * La conversación de una solicitud de cambio de horario, como un chat: lo del equipo de quien mira a la derecha, lo del
 * otro a la izquierda y lo que pasa solo (el envío a la federación, que el calendario lo recoja, que caduque) en el centro.
 */
const props = defineProps<{ entries: RescheduleEntryDto[]; match: Pick<MatchDto, 'homeTeam' | 'awayTeam'> }>();

const firstProposal = computed(() => props.entries.find((e) => e.kind === 'Proposal')?.id ?? null);
const teamName = (id: string | null) =>
  id === props.match.homeTeam.id ? props.match.homeTeam.name : id === props.match.awayTeam.id ? props.match.awayTeam.name : '';
</script>

<template>
  <ol class="space-y-3" aria-label="Conversación del cambio de horario">
    <li v-for="entry in entries" :key="entry.id" class="flex" :class="isSystemEntry(entry) ? 'justify-center' : entry.mine ? 'justify-end' : 'justify-start'">
      <p v-if="isSystemEntry(entry)" class="flex max-w-full items-start gap-2 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-xs text-slate-600">
        <Icon v-if="rescheduleEntryIcon[entry.kind]" :icon="rescheduleEntryIcon[entry.kind]!" class="mt-0.5 h-3 w-3 shrink-0 text-slate-500" />
        <span class="min-w-0 break-words">{{ rescheduleEntryText(entry, false) }} · {{ formatKickoff(entry.createdAt) }}</span>
      </p>

      <div
        v-else
        class="w-fit min-w-0 max-w-[min(36rem,92%)] rounded-2xl border px-3.5 py-2.5 text-sm"
        :class="entry.mine ? 'rounded-br-md border-info-line bg-info-soft' : 'rounded-bl-md border-line bg-surface-2'"
      >
        <p class="flex flex-wrap items-baseline gap-x-2 text-xs text-slate-500">
          <span class="font-semibold text-slate-700">{{ rescheduleAuthor(entry) }}</span>
          <span v-if="!entry.authorIsClub">{{ teamName(entry.teamId) }}</span>
          <span>· {{ formatKickoff(entry.createdAt) }}</span>
        </p>
        <p v-if="entry.kind !== 'Message'" class="mt-1 flex items-start gap-2 font-semibold text-slate-900">
          <Icon v-if="rescheduleEntryIcon[entry.kind]" :icon="rescheduleEntryIcon[entry.kind]!" class="mt-1 h-3 w-3 shrink-0 text-accent-400" />
          <span class="min-w-0 break-words">{{ rescheduleEntryText(entry, entry.id === firstProposal) }}</span>
        </p>
        <p v-if="entry.text && entry.kind !== 'SentToFederation'" class="mt-1 whitespace-pre-line break-words text-slate-700">{{ entry.text }}</p>
      </div>
    </li>
  </ol>
</template>
