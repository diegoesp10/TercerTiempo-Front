<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { api } from '@/api';
import ExerciseCopyModal from '@/components/personal/ExerciseCopyModal.vue';
import OwnToolsLocked from '@/components/personal/OwnToolsLocked.vue';
import ExerciseLibraryEditor from '@/components/trainings/ExerciseLibraryEditor.vue';
import Alert from '@/components/ui/Alert.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import Spinner from '@/components/ui/Spinner.vue';
import { useAccountLicense } from '@/composables/useAccountLicense';
import { useAsync } from '@/composables/useAsync';
import { useAuthStore } from '@/stores/auth';
import type { ExerciseDto, ExercisesCopiedDto } from '@/types/api';

/**
 * Biblioteca propia del técnico: sus ejercicios, no los de un club. La lleva consigo tenga plantilla o no, la usa al
 * planificar sus sesiones y, con plantilla, la copia a la del club (o se trae la del club) con un clic.
 */
const auth = useAuthStore();
const license = useAccountLicense();
const { data, loading, error } = useAsync(() => Promise.all([api.personal.exercises(), api.trainings.catalog()]), { redirectOnError: false });

const exercises = shallowRef<ExerciseDto[]>([]);
watch(data, (value) => {
  exercises.value = value?.[0] ?? [];
});
const exerciseTypes = computed(() => data.value?.[1].exerciseTypes ?? []);
const squads = computed(() => auth.coachSquads);

const copyOpen = ref(false);
const notice = ref<string | null>(null);

function onCopied(result: { toSquad: boolean; squadName: string; copied: ExercisesCopiedDto }) {
  copyOpen.value = false;
  if (!result.toSquad) exercises.value = result.copied.library;
  const { copied, skipped } = result.copied;
  const what = copied === 1 ? '1 ejercicio copiado' : `${copied} ejercicios copiados`;
  const where = result.toSquad ? `a la biblioteca de ${result.squadName}` : 'a tu biblioteca';
  const already = skipped ? ` (${skipped === 1 ? '1 ya estaba' : `${skipped} ya estaban`})` : '';
  notice.value = `${what} ${where}${already}.`;
}
</script>

<template>
  <PageHeader title="Mi biblioteca" subtitle="Tus ejercicios, no los de un club: los llevas contigo tengas plantilla o no y los tienes a mano al planificar.">
    <template #actions>
      <button v-if="squads.length && !license.locked.value" type="button" class="btn-secondary" @click="copyOpen = true">
        <Icon icon="copy" class="mr-1.5 h-3.5 w-3.5" />Copiar con una plantilla
      </button>
      <RouterLink :to="{ name: 'my-planner' }" class="btn-ghost">
        <Icon icon="calendar-days" class="mr-1.5 h-3.5 w-3.5" />Planificación
      </RouterLink>
    </template>
  </PageHeader>

  <OwnToolsLocked v-if="license.locked.value" :individual="license.individual.value" what="Tu biblioteca" />
  <Spinner v-else-if="loading && !data" />
  <Alert v-else-if="error" kind="error">{{ error }}</Alert>

  <template v-else-if="data">
    <Alert v-if="notice" kind="success" class="mb-4">{{ notice }}</Alert>
    <p v-if="!squads.length" class="mb-4 text-sm text-slate-500">
      <Icon icon="circle-info" class="mr-1 h-3.5 w-3.5 text-accent-400" />Cuando entres en un club, copias tus ejercicios a la biblioteca de su plantilla con un clic.
    </p>
    <div class="card">
      <ExerciseLibraryEditor
        :squad-id="null"
        :exercises="exercises"
        :exercise-types="exerciseTypes"
        :readonly="false"
        empty-text="Crea el primero con el formulario: lo tendrás a mano al planificar tus sesiones."
        @changed="exercises = $event"
      />
    </div>

    <ExerciseCopyModal :open="copyOpen" :squads="squads" :mine="exercises" @close="copyOpen = false" @copied="onCopied" />
  </template>
</template>
