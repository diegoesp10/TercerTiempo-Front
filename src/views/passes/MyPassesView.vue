<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import ResponsiveTabs from '@/components/ui/ResponsiveTabs.vue';
import Spinner from '@/components/ui/Spinner.vue';
import type { TabItem } from '@/components/ui/tabs';
import { useAuthStore } from '@/stores/auth';
import type { GivenPassesDto, MyPassesDto } from '@/types/api';
import GivenPassesTable from '@/components/passes/GivenPassesTable.vue';
import MyPassRequestsTable from '@/components/passes/MyPassRequestsTable.vue';
import PassesToRedeemTable from '@/components/passes/PassesToRedeemTable.vue';
import PassGenerator from '@/components/passes/PassGenerator.vue';
import RedeemedPassesTable from '@/components/passes/RedeemedPassesTable.vue';

// «Mis pases», todo en su ventana: los canjeados, los que tiene por canjear, sus solicitudes y, para el cuerpo técnico,
// los que ha dado (si los han canjeado, quién y cuándo) y generar uno nuevo. Los del club van en «Pases del club».
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const mine = shallowRef<MyPassesDto | null>(null);
const given = shallowRef<GivenPassesDto | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const [passes, gave] = await Promise.all([api.passes.mine(), auth.isCoach ? api.passes.given() : Promise.resolve(null)]);
    mine.value = passes;
    given.value = gave;
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
void load();

// Tras generar, revocar o retirar se vuelve a leer sin el spinner: la pestaña se queda como está.
async function refresh(part: 'mine' | 'given') {
  try {
    if (part === 'mine') mine.value = await api.passes.mine();
    else given.value = await api.passes.given();
  } catch (e) {
    error.value = errorMessage(e);
  }
}

// El técnico ve lo que ha dado si puede dar pases (está en el cuerpo técnico de alguna plantilla) o ya dio alguno.
const gives = computed(() => !!given.value && (given.value.canGive || given.value.passes.length > 0));
const canGive = computed(() => !!given.value?.canGive);
const waiting = computed(() => mine.value?.toRedeem.filter((p) => p.status === 'Pending').length ?? 0);
const openRequests = computed(() => mine.value?.requests.filter((r) => r.status === 'Pending').length ?? 0);

type Tab = 'canjeados' | 'por-canjear' | 'generados' | 'generar' | 'solicitudes';
const tabs = computed<TabItem[]>(() => [
  { key: 'canjeados', label: 'Canjeados', count: mine.value?.passes.length || null },
  { key: 'por-canjear', label: 'Por canjear', count: waiting.value || null },
  ...(gives.value ? [{ key: 'generados', label: 'Generados', count: given.value?.passes.length || null }] : []),
  ...(canGive.value ? [{ key: 'generar', label: 'Generar un pase', short: 'Generar' }] : []),
  { key: 'solicitudes', label: 'Solicitudes', count: openRequests.value || null },
]);
const tab = computed<Tab>(() => (tabs.value.find((t) => t.key === route.query.tab)?.key as Tab | undefined) ?? 'canjeados');
// Al cambiar de pestaña se olvida lo elegido en «Generar un pase» (plantilla y partido van en la dirección).
const selectTab = (key: Tab) => void router.replace({ query: { tab: key === 'canjeados' ? undefined : key } });

const subtitle = computed(() =>
  gives.value
    ? 'Los pases que has canjeado, los que tienes por canjear, los que has dado tú (si los han canjeado, quién y cuándo) y tus solicitudes de acceso.'
    : 'Los partidos de otros equipos cuyo acta interna o vídeo puedes ver, los pases que tienes por canjear y tus solicitudes de acceso.',
);
</script>

<template>
  <div class="mx-auto max-w-narrow">
    <PageHeader title="Mis pases" :subtitle="subtitle" />

    <div class="mb-4 flex justify-end">
      <RouterLink :to="{ name: 'pass' }" class="btn-secondary"><Icon icon="ticket" class="mr-1.5 h-3.5 w-3.5" />Canjear un código</RouterLink>
    </div>

    <Alert v-if="auth.isClub" kind="info" class="mb-4">
      Aquí están los pases que habéis canjeado de otros clubes. Los que da el club (generarlos y ver si los han canjeado,
      quién y cuándo) están en <RouterLink :to="{ path: '/club/pases', query: { tab: 'generados' } }" class="font-medium underline">Pases del club</RouterLink>.
    </Alert>

    <Alert v-if="error" kind="error" class="mb-4">{{ error }}</Alert>
    <Spinner v-if="loading && !mine" />

    <template v-else-if="mine">
      <ResponsiveTabs :items="tabs" :model-value="tab" label="Mis pases" class="mb-4" @update:model-value="(key) => selectTab(key as Tab)" />

      <section v-if="tab === 'canjeados'" class="card">
        <h2 class="sr-only">Pases canjeados</h2>
        <p class="text-xs text-slate-500">Lo que te abre cada uno (el acta interna, el vídeo o los dos de ese partido) se queda en tu cuenta para siempre.</p>
        <p v-if="mine.passes.length === 0" class="mt-3 text-sm text-slate-500">
          Todavía no has canjeado ninguno. Desde la página de un partido de una plantilla abierta a solicitudes puedes pedirle
          acceso a su club; si te dan un código, canjéalo con «Canjear un código».
        </p>
        <RedeemedPassesTable v-else :passes="mine.passes" class="mt-3" />
      </section>

      <section v-else-if="tab === 'por-canjear'" class="card">
        <h2 class="sr-only">Pases por canjear</h2>
        <p class="text-xs text-slate-500">
          Los pases de tus solicitudes aprobadas y los que te han mandado un club o un técnico: solo los puedes canjear tú,
          hasta la fecha que dice cada uno. Si tienen precio, se paga al canjearlos. Si alguien te da un código suelto,
          canjéalo con «Canjear un código».
        </p>
        <p v-if="mine.toRedeem.length === 0" class="mt-3 text-sm text-slate-500">No tienes ningún pase por canjear.</p>
        <PassesToRedeemTable v-else :passes="mine.toRedeem" class="mt-3" />
      </section>

      <section v-else-if="tab === 'generados' && given" class="card">
        <h2 class="sr-only">Pases que has dado</h2>
        <p class="mb-3 text-xs text-slate-500">
          Los que has generado tú, aquí o en la pestaña «Pases» del acta interna de cada partido. Solo se revocan los que
          siguen sin canjear: uno canjeado, aunque fuera gratis, ya es de quien lo canjeó. Los de plantillas en las que ya
          no estás se siguen viendo, pero ya no los puedes revocar.
        </p>
        <GivenPassesTable :passes="given.passes" @changed="refresh('given')" />
      </section>

      <PassGenerator v-else-if="tab === 'generar'" @changed="refresh('given')" />

      <section v-else-if="tab === 'solicitudes'" class="card">
        <h2 class="sr-only">Solicitudes de acceso</h2>
        <p class="text-xs text-slate-500">
          Lo que has pedido a otros clubes. Cuando aprueban una, el pase te llega a «Por canjear».
        </p>
        <p v-if="mine.requests.length === 0" class="mt-3 text-sm text-slate-500">No has pedido acceso a ningún partido.</p>
        <MyPassRequestsTable v-else :requests="mine.requests" class="mt-3" @changed="refresh('mine')" />
      </section>
    </template>
  </div>
</template>
