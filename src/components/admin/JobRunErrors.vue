<script setup lang="ts">
import { computed, ref } from 'vue';
import { adminApi } from '@/api/admin';
import { ApiError, errorMessage } from '@/api/http';
import { needsReview, reviewLabels } from '@/components/admin/jobs';
import { confirmDialog } from '@/composables/useConfirm';
import type { JobErrorsReview, JobRunDto } from '@/types/api';
import { formatKickoff, formatTime } from '@/utils/format';

/**
 * Los errores de una ejecución de /jobs (o su fallo, si no dejó mensajes). Pendientes salen en ámbar; marcados como
 * vistos o solucionados dejan de llamar la atención y se pueden volver a dejar pendientes. «Borrar» saca la ejecución
 * entera del historial.
 */
const props = defineProps<{
  run: JobRunDto;
  token: string;
  /** Nombre del trabajo, para la confirmación de borrar. */
  title?: string;
  /** La recarga de quien lo enseña: se espera a ella para no enseñar un instante lo de antes. */
  reload: () => Promise<void>;
}>();
const emit = defineEmits<{ unauthorized: [] }>();

type Action = JobErrorsReview | 'pending' | 'delete';

const details = ref<HTMLDetailsElement | null>(null);
const doing = ref<Action | null>(null);
const error = ref<string | null>(null);

const reviewed = computed(() => props.run.errorsReview ?? null);
const count = computed(() => `${props.run.errors.length} ${props.run.errors.length === 1 ? 'error' : 'errores'}`);
const reviewedText = computed(() => {
  if (!reviewed.value) return '';
  const at = props.run.errorsReviewedAt;
  if (!at) return reviewLabels[reviewed.value];
  const today = new Date(at).toDateString() === new Date().toDateString();
  return `${reviewLabels[reviewed.value]} ${today ? `a las ${formatTime(at)}` : `el ${formatKickoff(at)}`}`;
});

async function act(action: Action, call: () => Promise<unknown>) {
  doing.value = action;
  error.value = null;
  try {
    await call();
    await props.reload();
    // Visto o solucionado: el bloque se cierra y en su línea queda cuándo.
    if ((action === 'seen' || action === 'solved') && details.value) details.value.open = false;
  } catch (e) {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
      emit('unauthorized');
      return;
    }
    error.value = errorMessage(e);
    // Ya no está en el historial (la borró otra pestaña o caducó): la recarga la quita de la lista.
    if (e instanceof ApiError && e.status === 404) await props.reload();
  } finally {
    doing.value = null;
  }
}

const review = (value: JobErrorsReview | null) =>
  act(value ?? 'pending', () => adminApi.reviewRuns(props.token, [props.run.id], value));

async function remove() {
  const confirmed = await confirmDialog({
    title: 'Borrar la ejecución',
    message: `${props.title ? `«${props.title}» del` : 'La ejecución del'} ${formatKickoff(props.run.startedAt)} sale del historial con sus errores y no se puede deshacer. Las llamadas que hizo siguen en «Últimas llamadas».`,
    confirmLabel: 'Borrar',
    danger: true,
  });
  if (confirmed) await act('delete', () => adminApi.deleteRun(props.token, props.run.id));
}
</script>

<template>
  <details v-if="needsReview(run)" ref="details" class="text-xs">
    <summary class="cursor-pointer break-words" :class="reviewed ? 'text-slate-500' : 'text-warning'">
      <template v-if="reviewed">
        <Icon :icon="reviewed === 'solved' ? 'circle-check' : 'eye'" class="mr-1 inline-block h-3 w-3 align-[-0.125em]" :class="reviewed === 'solved' ? 'text-success' : ''" />{{ reviewedText }}{{ run.errors.length ? ` · ${count}` : '' }}
      </template>
      <template v-else>{{ run.errors.length ? count : 'Pendiente de revisar' }}</template>
    </summary>
    <ul v-if="run.errors.length" class="mt-1 max-h-40 space-y-1 overflow-y-auto" :class="reviewed ? 'text-slate-500' : 'text-slate-600'">
      <li v-for="(message, i) in run.errors" :key="i" class="break-words">{{ message }}</li>
    </ul>
    <p v-else class="mt-1 text-slate-500">No dejó mensajes de error: lo que pasó está en su resumen.</p>
    <p v-if="error" class="mt-1 text-danger" role="alert">{{ error }}</p>
    <div class="mt-2 flex flex-wrap gap-1.5">
      <template v-if="!reviewed">
        <button type="button" class="btn-secondary btn-sm" v-busy="doing === 'seen'" :disabled="doing !== null" @click="review('seen')">
          <Icon icon="eye" class="h-3 w-3" /> Visto
        </button>
        <button type="button" class="btn-secondary btn-sm" v-busy="doing === 'solved'" :disabled="doing !== null" @click="review('solved')">
          <Icon icon="check" class="h-3 w-3" /> Solucionado
        </button>
      </template>
      <button v-else type="button" class="btn-ghost btn-sm" v-busy="doing === 'pending'" :disabled="doing !== null" @click="review(null)">
        <Icon icon="arrow-rotate-left" class="h-3 w-3" /> Volver a pendiente
      </button>
      <button v-if="run.status !== 'running'" type="button" class="btn-ghost-danger btn-sm" v-busy="doing === 'delete'" :disabled="doing !== null" @click="remove">
        <Icon icon="trash" class="h-3 w-3" /> Borrar
      </button>
    </div>
  </details>
</template>
