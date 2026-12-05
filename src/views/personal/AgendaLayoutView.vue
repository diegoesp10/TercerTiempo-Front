<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import PageHeader from '@/components/ui/PageHeader.vue';
import ResponsiveTabs from '@/components/ui/ResponsiveTabs.vue';
import type { TabItem } from '@/components/ui/tabs';
import { useAuthStore } from '@/stores/auth';

/**
 * «Agenda» del técnico, con club o sin él: el calendario (sus sesiones y, con plantilla, sus partidos y entrenamientos),
 * con plantilla la asistencia a sus entrenamientos, su biblioteca de ejercicios y su seguimiento de equipos y jugadores,
 * en pestañas. La plantilla elegida (`?plantilla=`) pasa del calendario a la asistencia y al revés.
 */
const auth = useAuthStore();
const route = useRoute();

const subtitle = computed(() =>
  auth.coachSquads.length
    ? 'Los partidos y entrenamientos de tus plantillas y tus propias sesiones, con la asistencia, tu biblioteca de ejercicios y lo que sigues.'
    : 'Tus sesiones en un calendario propio, tu biblioteca de ejercicios y lo que sigues.',
);

const tabs = computed<TabItem[]>(() => {
  const plantilla = typeof route.query.plantilla === 'string' && route.query.plantilla ? route.query.plantilla : undefined;
  const query = plantilla ? { plantilla } : {};
  return [
    { key: 'agenda', label: 'Calendario', icon: 'calendar-days', to: { name: 'agenda', query }, title: 'Tus sesiones y los partidos y entrenamientos de tus plantillas' },
    ...(auth.coachSquads.length
      ? [{ key: 'agenda-attendance', label: 'Asistencia', icon: 'calendar-check', to: { name: 'agenda-attendance', query }, title: 'La asistencia de tus jugadores a los entrenamientos' }]
      : []),
    { key: 'my-library', label: 'Biblioteca', icon: 'book-open', to: { name: 'my-library' }, title: 'Tu biblioteca de ejercicios' },
    { key: 'agenda-follows', label: 'Seguimiento', icon: 'star', to: { name: 'agenda-follows' }, title: 'Equipos y jugadores que sigues' },
  ];
});
const activeTab = computed(() => String(route.name ?? ''));
</script>

<template>
  <PageHeader title="Agenda" :subtitle="subtitle" />
  <ResponsiveTabs :items="tabs" :model-value="activeTab" label="Secciones de la agenda" class="mb-6" />

  <!-- Las pestañas se cambian con un fundido corto; la cabecera se queda montada. -->
  <RouterView v-slot="{ Component, route: tabRoute }">
    <Transition name="tab" mode="out-in">
      <div :key="tabRoute.path">
        <component :is="Component" />
      </div>
    </Transition>
  </RouterView>
</template>
