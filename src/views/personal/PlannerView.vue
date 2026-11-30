<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import OwnToolsLocked from '@/components/personal/OwnToolsLocked.vue';
import PlannedSessionModal from '@/components/personal/PlannedSessionModal.vue';
import PlannerCalendar from '@/components/personal/PlannerCalendar.vue';
import Alert from '@/components/ui/Alert.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import Spinner from '@/components/ui/Spinner.vue';
import { useAccountLicense } from '@/composables/useAccountLicense';
import { useAsync } from '@/composables/useAsync';
import type { PlannedSessionDto } from '@/types/api';

/**
 * Planificación del técnico: sesiones con sus ejercicios en un calendario propio, sin jugadores ni asistencia. Es su
 * cuaderno, tenga plantilla o no; los ejercicios salen de su biblioteca o se escriben sueltos.
 */
const license = useAccountLicense();
// El catálogo (tipos, duraciones) y la biblioteca, una vez; las sesiones, las de los días que se ven.
const { data, loading, error } = useAsync(() => Promise.all([api.trainings.catalog(), api.personal.exercises()]), { redirectOnError: false });
const catalog = computed(() => data.value?.[0] ?? null);
const library = computed(() => data.value?.[1] ?? []);

const sessions = shallowRef<PlannedSessionDto[]>([]);
const sessionsError = ref<string | null>(null);
let range: { from: string; to: string } | null = null;
let latest = 0;

async function loadRange(next: { from: string; to: string }) {
  range = next;
  const call = ++latest;
  sessionsError.value = null;
  try {
    const list = await api.personal.planned(next.from, next.to);
    if (call === latest) sessions.value = list;
  } catch (e) {
    if (call === latest) sessionsError.value = errorMessage(e);
  }
}

const modalOpen = ref(false);
const editing = ref<PlannedSessionDto | null>(null);
const proposedDate = ref<string | null>(null);
const proposedTime = ref<string | null>(null);

function planAt(date: string | null, time: string | null = null) {
  editing.value = null;
  proposedDate.value = date;
  proposedTime.value = time;
  modalOpen.value = true;
}
function open(session: PlannedSessionDto) {
  editing.value = session;
  modalOpen.value = true;
}
function onSaved() {
  modalOpen.value = false;
  if (range) void loadRange(range);
}
function onDeleted(id: string) {
  modalOpen.value = false;
  sessions.value = sessions.value.filter((s) => s.id !== id);
}
</script>

<template>
  <PageHeader title="Planificación" subtitle="Tus sesiones con sus ejercicios en un calendario propio, sin jugadores ni asistencia.">
    <template #actions>
      <button v-if="!license.locked.value && data" type="button" class="btn-primary" @click="planAt(null)">
        <Icon icon="plus" class="mr-1.5 h-3.5 w-3.5" />Nueva sesión
      </button>
      <RouterLink :to="{ name: 'my-library' }" class="btn-ghost">
        <Icon icon="book-open" class="mr-1.5 h-3.5 w-3.5" />Mi biblioteca
      </RouterLink>
    </template>
  </PageHeader>

  <OwnToolsLocked v-if="license.locked.value" :individual="license.individual.value" what="Tu planificación" />
  <Spinner v-else-if="loading && !data" />
  <Alert v-else-if="error" kind="error">{{ error }}</Alert>

  <template v-else-if="data">
    <Alert v-if="sessionsError" kind="error" class="mb-4">{{ sessionsError }}</Alert>
    <div class="card">
      <PlannerCalendar :sessions="sessions" :selected-id="modalOpen ? editing?.id ?? null : null" @range="loadRange" @select="open" @plan="planAt" />
    </div>

    <PlannedSessionModal
      :open="modalOpen"
      :session="editing"
      :date="proposedDate"
      :time="proposedTime"
      :library="library"
      :catalog="catalog"
      @close="modalOpen = false"
      @saved="onSaved"
      @deleted="onDeleted"
    />
  </template>
</template>
