<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import Alert from '@/components/ui/Alert.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import ResponsiveTabs from '@/components/ui/ResponsiveTabs.vue';
import type { TabItem } from '@/components/ui/tabs';
import { pendingCallUps, providePlayerCallUps } from '@/composables/usePlayerCallUps';
import { useAuthStore } from '@/stores/auth';

/**
 * «Agenda» del jugador, en la cabecera: la de su plantilla, la única que tiene (desde el 01-12-2026 la plantilla ya no
 * tiene pestaña «Agenda»). En pestañas, el calendario con los entrenamientos y partidos que prepara su cuerpo técnico y
 * «Mis convocatorias» (05-12-2026; antes, su propia entrada en la cabecera), que son solo de partidos: a los
 * entrenamientos se cita a toda la plantilla y no se firman.
 */
const auth = useAuthStore();
const route = useRoute();
const squad = computed(() => auth.playerSquad);
const subtitle = computed(() =>
  squad.value
    ? `Los entrenamientos y partidos de ${squad.value.teamName} y tus convocatorias. Los prepara tu cuerpo técnico.`
    : 'Los entrenamientos y partidos de tu equipo y tus convocatorias.',
);

const callUps = providePlayerCallUps();
const pending = computed(() => pendingCallUps(callUps.data.value).length);

const tabs = computed<TabItem[]>(() => [
  { key: 'player-agenda', label: 'Calendario', icon: 'calendar-days', to: { name: 'player-agenda' }, title: 'Los entrenamientos y partidos de tu equipo' },
  {
    key: 'my-callups',
    label: 'Mis convocatorias',
    short: 'Convocatorias',
    icon: 'futbol',
    to: { name: 'my-callups' },
    count: pending.value || null,
    title: pending.value ? `Convocatorias de partido por contestar: ${pending.value}` : 'Tus convocatorias de partido',
  },
]);
const activeTab = computed(() => String(route.name ?? ''));
</script>

<template>
  <PageHeader title="Agenda" :subtitle="subtitle" />

  <Alert v-if="!squad" kind="info">
    Todavía no estás vinculado a ninguna plantilla. <RouterLink to="/invitacion" class="font-medium underline">Vincúlate con el código de tu cuerpo técnico</RouterLink> y aquí verás sus entrenamientos, sus partidos y tus convocatorias.
  </Alert>
  <template v-else>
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
</template>
