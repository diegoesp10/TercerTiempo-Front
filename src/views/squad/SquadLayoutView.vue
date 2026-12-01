<script setup lang="ts">
import { computed, provide, ref, shallowRef, toRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '@/api';
import { ApiError, errorMessage, revalidated, staleReads } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import ResponsiveTabs from '@/components/ui/ResponsiveTabs.vue';
import Spinner from '@/components/ui/Spinner.vue';
import type { TabItem } from '@/components/ui/tabs';
import TeamCrest from '@/components/teams/TeamCrest.vue';
import { squadKey } from '@/composables/useSquad';
import { useViewer } from '@/composables/useViewer';
import { useAuthStore } from '@/stores/auth';
import type { SquadDetailDto } from '@/types/api';
import { levelLabel, staffRoleLabels, visibilityLabels } from '@/utils/format';

const props = defineProps<{ squadId: string }>();

const auth = useAuthStore();
const route = useRoute();

const detail = shallowRef<SquadDetailDto | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);
const forbidden = ref(false);
const licenseCode = ref<string | null>(null);

async function reload() {
  loading.value = true;
  error.value = null;
  forbidden.value = false;
  const staleBefore = staleReads();
  try {
    detail.value = await api.squads.get(props.squadId);
    if (staleReads() !== staleBefore) void refreshDetail();
  } catch (e) {
    error.value = errorMessage(e);
    forbidden.value = e instanceof ApiError && e.status === 403;
    licenseCode.value = e instanceof ApiError && e.code?.startsWith('license.') ? e.code : null;
  } finally {
    loading.value = false;
  }
}

// Al volver a la plantilla se pinta la de la caché; cuando llega la nueva, se cambia solo si algo cambió.
async function refreshDetail() {
  const squadId = props.squadId;
  await revalidated();
  try {
    const fresh = await api.squads.get(squadId);
    if (squadId === props.squadId && JSON.stringify(fresh) !== JSON.stringify(detail.value)) detail.value = fresh;
  } catch {
    // Se queda la que se estaba viendo.
  }
}

watch(() => props.squadId, () => void reload(), { immediate: true });

provide(squadKey, { squadId: toRef(props, 'squadId'), detail, reload });

const summary = computed(() => detail.value?.summary ?? null);
const isMyPlayerSquad = computed(() => auth.playerSquad?.squadId === props.squadId);
const { isAdmin } = useViewer();

// La agenda (entrenamientos y partidos) ya no es una pestaña: está en la agenda de cada cuenta, en la cabecera. El
// administrador, que no tiene agenda propia, la abre en su página con el botón «Agenda» de la cabecera de la plantilla.
const tabs = computed<TabItem[]>(() =>
  [
    { name: 'squad', label: 'Plantilla' },
    { name: 'squad-matches', label: 'Partidos y actas' },
    { name: 'squad-stats', label: 'Estadísticas' },
    { name: 'squad-compare', label: 'Comparador' },
  ].map((tab) => ({ key: tab.name, label: tab.label, to: { name: tab.name, params: { squadId: props.squadId } } })),
);
const activeTab = computed(() => String(route.name ?? ''));
</script>

<template>
  <Spinner v-if="loading && !detail" />

  <template v-else-if="error">
    <Alert v-if="licenseCode === 'license.required'" kind="warning">
      <strong>Este equipo no tiene licencia vigente en Tercer Tiempo.</strong> Sus actas, estadísticas, lesiones y vídeos se conservan, pero nadie del equipo puede verlos hasta que el club renueve la licencia.
      <template v-if="auth.isClub"> <RouterLink :to="{ name: 'licenses' }" class="font-medium underline">Renovar la licencia</RouterLink>.</template>
      <template v-else> Pídeselo a tu club.</template>
    </Alert>
    <Alert v-else-if="licenseCode === 'license.viewer_required'" kind="warning">
      Lo interno de otros equipos es privado: solo se ve el acta interna o el vídeo de un partido con un pase que te dé su club, desde la página del partido. Los resultados y las actas públicas siguen visibles.
    </Alert>
    <Alert v-else-if="forbidden" kind="warning">
      Esta plantilla es <strong>privada</strong>: solo su club, su cuerpo técnico y sus jugadores vinculados ven sus actas y estadísticas. Para un partido concreto, su club puede darte un pase desde la página del partido.
      <template v-if="auth.isCoach"> ¿Eres de su cuerpo técnico? Tu club te entrega un código de acceso: <RouterLink to="/codigo-acceso" class="font-medium underline">canjéalo</RouterLink>.</template>
      <template v-else-if="auth.isPlayer"> ¿Juegas en el equipo? <RouterLink to="/invitacion" class="font-medium underline">Vincúlate con el código de tu cuerpo técnico</RouterLink>.</template>
      <template v-else> <RouterLink to="/login" class="font-medium underline">Entra</RouterLink> si formas parte del equipo.</template>
    </Alert>
    <Alert v-else kind="error">{{ error }}</Alert>
  </template>

  <template v-else-if="summary && detail">
    <div class="mb-6 flex flex-wrap items-center gap-4">
      <TeamCrest :src="summary.teamCrestUrl" :name="summary.teamName" :short-name="summary.teamShortName" size="lg" />
      <div class="min-w-0 flex-1">
        <h1 class="text-2xl font-semibold tracking-tight text-slate-900">
          <RouterLink :to="{ name: 'team', params: { teamId: summary.teamId } }" class="hover:text-accent-400">{{ summary.teamName }}</RouterLink>
        </h1>
        <p class="text-sm text-slate-500">{{ levelLabel(summary.competitionLevel) }} · {{ summary.competitionName }} · {{ summary.seasonLabel }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <Badge :tone="summary.visibility === 'Public' ? 'green' : 'slate'">Plantilla {{ visibilityLabels[summary.visibility].toLowerCase() }}</Badge>
        <Badge v-if="summary.myRole" tone="blue">{{ staffRoleLabels[summary.myRole] }}</Badge>
        <Badge v-else-if="auth.isClub && detail?.canSupervise" tone="blue" title="El club consulta todo lo de la plantilla; la lleva su cuerpo técnico">Tu club · consulta</Badge>
        <Badge v-else-if="isMyPlayerSquad" tone="green">Tu plantilla</Badge>
        <span class="text-xs text-slate-500">{{ summary.playersCount }} jugadores · {{ summary.staffCount }} en el staff</span>
        <RouterLink
          v-if="isAdmin"
          :to="{ name: 'squad-trainings', params: { squadId } }"
          class="btn-secondary btn-sm"
          title="Los entrenamientos y partidos de la plantilla en un calendario, en solo lectura"
        >
          <Icon icon="calendar-check" class="mr-1.5 h-3.5 w-3.5" />Agenda
        </RouterLink>
      </div>
    </div>

    <ResponsiveTabs :items="tabs" :model-value="activeTab" label="Secciones de la plantilla" class="mb-6" />

    <!-- Las pestañas se cambian con un fundido corto; la cabecera de la plantilla se queda montada. -->
    <RouterView v-slot="{ Component, route: tabRoute }">
      <Transition name="tab" mode="out-in">
        <div :key="tabRoute.path">
          <component :is="Component" />
        </div>
      </Transition>
    </RouterView>
  </template>
</template>
