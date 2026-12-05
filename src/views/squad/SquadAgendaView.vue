<script setup lang="ts">
import { computed } from 'vue';
import { api } from '@/api';
import TeamCrest from '@/components/teams/TeamCrest.vue';
import SquadAgendaBoard from '@/components/trainings/SquadAgendaBoard.vue';
import Alert from '@/components/ui/Alert.vue';
import Spinner from '@/components/ui/Spinner.vue';
import { useAsync } from '@/composables/useAsync';
import { useBackFallback } from '@/composables/useBackFallback';
import { levelLabel } from '@/utils/format';

/**
 * La agenda de una plantilla para el administrador, que no tiene agenda propia: se abre con el botón «Agenda» de la
 * cabecera de la plantilla (no es una pestaña) y enseña, en solo lectura, lo que veía en la antigua pestaña: el
 * calendario, «Lo próximo», cada entrenamiento con sus ejercicios, la convocatoria de cada partido y la biblioteca. Las
 * cuentas no llegan aquí: el router las lleva a su propia agenda (router/squadAgenda.ts).
 */
const props = defineProps<{ squadId: string }>();

useBackFallback(() => ({ to: { name: 'squad', params: { squadId: props.squadId } }, label: 'Volver a la plantilla' }));

// La cabecera; la agenda pide la plantilla a la vez y la API la sirve una sola vez.
const squad = useAsync(() => api.squads.get(props.squadId), { redirectOnError: false });
const summary = computed(() => squad.data.value?.summary ?? null);
</script>

<template>
  <div>
    <Spinner v-if="squad.loading.value && !summary" />
    <Alert v-else-if="squad.error.value" kind="error">{{ squad.error.value }}</Alert>

    <template v-else-if="summary">
      <div class="mb-6 flex flex-wrap items-center gap-4">
        <TeamCrest :src="summary.teamCrestUrl" :name="summary.teamName" :short-name="summary.teamShortName" size="lg" />
        <div class="min-w-0 flex-1">
          <p class="eyebrow">Agenda de la plantilla · consulta</p>
          <h1 class="min-w-0 break-words text-2xl font-semibold tracking-tight text-slate-900">
            <RouterLink :to="{ name: 'squad', params: { squadId } }" class="hover:text-accent-400">{{ summary.teamName }}</RouterLink>
          </h1>
          <p class="text-sm text-slate-500">{{ levelLabel(summary.competitionLevel) }} · {{ summary.competitionName }} · {{ summary.seasonLabel }}</p>
        </div>
      </div>

      <SquadAgendaBoard
        :key="squadId"
        :squad-id="squadId"
        :team-id="summary.teamId"
        hint="La prepara su cuerpo técnico. Pulsa un entrenamiento para ver sus ejercicios y la asistencia, o un partido para ver su convocatoria."
      />
    </template>
  </div>
</template>
