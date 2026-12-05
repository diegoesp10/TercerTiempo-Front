<script setup lang="ts">
import { computed, defineAsyncComponent, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import OwnToolsLocked from '@/components/personal/OwnToolsLocked.vue';
import { useSquadDesks } from '@/components/trainings/squadDesks';
import Alert from '@/components/ui/Alert.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import { useAccountLicense } from '@/composables/useAccountLicense';
import { useAuthStore } from '@/stores/auth';
import type { SquadSummaryDto } from '@/types/api';

const TrainingAttendancePanel = defineAsyncComponent(() => import('@/components/trainings/attendance/TrainingAttendancePanel.vue'));

/**
 * La pestaña «Asistencia» de la Agenda del técnico: la asistencia a los entrenamientos de una de sus plantillas, aparte
 * del calendario. Es siempre la de una plantilla: la de `?plantilla=` (la misma que se elige en el calendario) o, si no
 * viene ninguna, la primera. Solo se pide al abrir la pestaña, y cada vez que se abre sale al día.
 */
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const license = useAccountLicense();
const desks = useSquadDesks();

const squads = computed<SquadSummaryDto[]>(() => auth.coachSquads);
const chosen = computed<SquadSummaryDto | null>(() => {
  const id = typeof route.query.plantilla === 'string' ? route.query.plantilla : null;
  return squads.value.find((s) => s.id === id) ?? squads.value[0] ?? null;
});
const options = computed(() => squads.value.map((s) => ({ value: s.id, label: s.teamName, title: `${s.competitionName} · ${s.seasonLabel}` })));
function choose(id: string) {
  void router.replace({ query: { ...route.query, plantilla: id } });
}

// Fotos y puestos de la plantilla para la tabla, y si quien mira puede verla.
const desk = computed(() => desks.deskOf(chosen.value?.id));
watch(chosen, (squad) => { if (squad) void desks.ensure(squad.id); }, { immediate: true });
</script>

<template>
  <OwnToolsLocked v-if="license.locked.value" :individual="license.individual.value" what="Tu agenda" />
  <Alert v-else-if="!chosen" kind="info">
    La asistencia es la de los entrenamientos de tus plantillas: cuando formes parte del cuerpo técnico de una, la verás aquí.
  </Alert>

  <template v-else>
    <section v-if="squads.length > 1" class="card mb-4">
      <ChoiceToggle :model-value="chosen.id" :options="options" label="Plantilla" @update:model-value="choose" />
    </section>

    <Alert v-if="desk.error" kind="warning" class="mb-4">No se ha podido cargar todo lo de {{ chosen.teamName }}: {{ desk.error }}</Alert>
    <Alert v-if="desk.detail?.canSupervise === false" kind="info">La asistencia de {{ chosen.teamName }} la ve su cuerpo técnico.</Alert>
    <TrainingAttendancePanel v-else :key="chosen.id" :squad-id="chosen.id" :photos="desk.photos" :positions="desk.positions" />
  </template>
</template>
