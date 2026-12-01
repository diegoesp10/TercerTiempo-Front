<script setup lang="ts">
import { computed } from 'vue';
import SquadAgendaBoard from '@/components/trainings/SquadAgendaBoard.vue';
import Alert from '@/components/ui/Alert.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import { useAuthStore } from '@/stores/auth';

/**
 * «Agenda» del jugador, en la cabecera: la de su plantilla, la única que tiene (desde el 01-12-2026 la plantilla ya no
 * tiene pestaña «Agenda»). Los entrenamientos y partidos que prepara su cuerpo técnico; el entrenamiento se abre aquí
 * mismo (sus ejercicios y, si no puede ir, el aviso) y el partido, en su convocatoria, para firmarla.
 */
const auth = useAuthStore();
const squad = computed(() => auth.playerSquad);
const subtitle = computed(() =>
  squad.value
    ? `Los entrenamientos y partidos de ${squad.value.teamName} en un calendario. Los prepara tu cuerpo técnico.`
    : 'Los entrenamientos y partidos de tu equipo en un calendario.',
);
</script>

<template>
  <div>
    <PageHeader title="Agenda" :subtitle="subtitle" />

    <Alert v-if="!squad" kind="info">
      Todavía no estás vinculado a ninguna plantilla. <RouterLink to="/invitacion" class="font-medium underline">Vincúlate con el código de tu cuerpo técnico</RouterLink> y aquí verás sus entrenamientos y partidos.
    </Alert>
    <SquadAgendaBoard
      v-else
      :key="squad.squadId"
      :squad-id="squad.squadId"
      :team-id="squad.teamId"
      hint="Pulsa un entrenamiento para ver sus ejercicios y, si no puedes ir, avisar a tu cuerpo técnico; o un partido para ver y firmar su convocatoria."
    />
  </div>
</template>
