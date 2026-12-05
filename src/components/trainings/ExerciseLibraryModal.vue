<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import Modal from '@/components/ui/Modal.vue';
import type { ExerciseDto, ExerciseTypeDto } from '@/types/api';
import ExerciseLibraryEditor from './ExerciseLibraryEditor.vue';

/**
 * Biblioteca de ejercicios de la plantilla, en un modal: los crea el cuerpo técnico una vez y los mete en las sesiones
 * que quiera (ExerciseLibraryEditor).
 */
const props = defineProps<{
  open: boolean;
  squadId: string;
  exercises: ExerciseDto[];
  exerciseTypes: ExerciseTypeDto[];
  readonly: boolean;
}>();
const emit = defineEmits<{ close: []; changed: [exercises: ExerciseDto[]] }>();

const editor = ref<InstanceType<typeof ExerciseLibraryEditor> | null>(null);
watch(
  () => props.open,
  async (open) => {
    if (!open) return;
    await nextTick();
    editor.value?.reset();
  },
);
</script>

<template>
  <Modal :open="open" title="Biblioteca de ejercicios" size="xl" @close="emit('close')">
    <template #header>
      <div class="flex min-w-0 items-center gap-3">
        <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-500/10 text-brand-500"><Icon icon="book-open" class="h-4 w-4" /></span>
        <div class="min-w-0">
          <h2 class="text-lg font-bold leading-tight text-slate-900">Biblioteca de ejercicios</h2>
          <p class="text-xs text-slate-500">
            {{ exercises.length === 1 ? '1 ejercicio' : `${exercises.length} ejercicios` }} ·
            {{ readonly ? 'los que ha preparado el cuerpo técnico' : 'toca uno para editarlo; los tendrás a mano en cada entrenamiento' }}
          </p>
        </div>
      </div>
    </template>

    <ExerciseLibraryEditor
      ref="editor"
      :squad-id="squadId"
      :exercises="exercises"
      :exercise-types="exerciseTypes"
      :readonly="readonly"
      @changed="emit('changed', $event)"
    />
  </Modal>
</template>
