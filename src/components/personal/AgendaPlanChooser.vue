<script setup lang="ts">
import { computed } from 'vue';
import TeamCrest from '@/components/teams/TeamCrest.vue';
import Modal from '@/components/ui/Modal.vue';
import type { SquadSummaryDto } from '@/types/api';
import { formatDate } from '@/utils/format';

/**
 * Qué se prepara en la Agenda al pulsar un hueco o «Nuevo entrenamiento»: una sesión propia (solo para el técnico, sin
 * jugadores) o un entrenamiento de una de sus plantillas (con sus jugadores, como en la agenda de la plantilla).
 */
const props = withDefaults(
  defineProps<{
    open: boolean;
    squads: SquadSummaryDto[];
    /** Día pulsado (YYYY-MM-DD) y, en las vistas por horas, la hora; null desde los botones. */
    date: string | null;
    time?: string | null;
    /** Desde «Nuevo entrenamiento»: solo las plantillas. */
    squadsOnly?: boolean;
  }>(),
  { time: null, squadsOnly: false },
);
const emit = defineEmits<{ close: []; own: []; squad: [squad: SquadSummaryDto] }>();

const when = computed(() => {
  if (!props.date) return null;
  const day = formatDate(`${props.date}T12:00:00`);
  return props.time ? `${day} a las ${props.time}` : day;
});
</script>

<template>
  <Modal :open="open" :title="squadsOnly ? 'Nuevo entrenamiento' : '¿Qué preparas?'" size="md" @close="emit('close')">
    <p v-if="when" class="mb-4 text-sm text-slate-600"><Icon icon="calendar-day" class="mr-1.5 h-3.5 w-3.5 text-brand-500" />{{ when }}</p>
    <p v-else-if="squadsOnly" class="mb-4 text-sm text-slate-600">¿Para qué plantilla?</p>

    <div class="grid gap-3">
      <button v-if="!squadsOnly" type="button" class="flex w-full items-start gap-3 rounded-xl border border-line bg-surface p-4 text-left transition hover:border-brand-500 hover:bg-surface-2" @click="emit('own')">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-l-[3px] border-line border-l-brand-500 bg-surface text-slate-600"><Icon icon="pen" class="h-3.5 w-3.5" /></span>
        <span class="min-w-0">
          <span class="block font-semibold text-slate-900">Una sesión tuya</span>
          <span class="block text-sm text-slate-500">Solo para ti, en tu agenda: con tus ejercicios, sin jugadores ni citación.</span>
        </span>
      </button>
      <button
        v-for="squad in squads"
        :key="squad.id"
        type="button"
        class="flex w-full items-start gap-3 rounded-xl border border-line bg-surface p-4 text-left transition hover:border-brand-500 hover:bg-surface-2"
        @click="emit('squad', squad)"
      >
        <TeamCrest :src="squad.teamCrestUrl" :name="squad.teamName" :short-name="squad.teamShortName" size="sm" class="mt-0.5 shrink-0" />
        <span class="min-w-0">
          <span class="block break-words font-semibold text-slate-900">Un entrenamiento de {{ squad.teamName }}</span>
          <span class="block text-sm text-slate-500">Con la plantilla: sus jugadores lo ven en su agenda, avisan si faltan y pasas lista.</span>
        </span>
      </button>
    </div>
  </Modal>
</template>
