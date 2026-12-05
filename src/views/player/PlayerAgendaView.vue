<script setup lang="ts">
import { computed } from 'vue';
import SquadAgendaBoard from '@/components/trainings/SquadAgendaBoard.vue';
import { useAuthStore } from '@/stores/auth';

/**
 * Pestaña «Calendario» de la agenda del jugador: los entrenamientos y partidos que prepara su cuerpo técnico. El
 * entrenamiento se abre aquí mismo (sus ejercicios y, si no puede ir, el aviso) y el partido, en su convocatoria, para
 * firmarla. La cabecera y el aviso de «sin plantilla» son de la agenda (PlayerAgendaLayoutView).
 */
const auth = useAuthStore();
const squad = computed(() => auth.playerSquad);
</script>

<template>
  <SquadAgendaBoard
    v-if="squad"
    :key="squad.squadId"
    :squad-id="squad.squadId"
    :team-id="squad.teamId"
    hint="Pulsa un entrenamiento para ver sus ejercicios y, si no puedes ir, avisar a tu cuerpo técnico; o un partido para ver y firmar su convocatoria."
  />
</template>
