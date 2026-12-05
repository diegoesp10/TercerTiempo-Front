<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import { exerciseTypeStyle } from '@/components/trainings/exerciseTypes';
import Alert from '@/components/ui/Alert.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import type { ChoiceOption } from '@/components/ui/choice';
import EmptyState from '@/components/ui/EmptyState.vue';
import Modal from '@/components/ui/Modal.vue';
import Spinner from '@/components/ui/Spinner.vue';
import type { ExerciseDto, ExercisesCopiedDto, SquadSummaryDto } from '@/types/api';
import { formatDurationMinutes } from '@/utils/format';

/**
 * Copiar ejercicios entre la biblioteca propia del técnico y la de una de sus plantillas, en los dos sentidos. Los que
 * ya están en la de destino (mismo nombre y tipo) no se repiten; las copias son independientes del original.
 */
const props = defineProps<{ open: boolean; squads: SquadSummaryDto[]; mine: ExerciseDto[] }>();
const emit = defineEmits<{ close: []; copied: [result: { toSquad: boolean; squadName: string; copied: ExercisesCopiedDto }] }>();

type Direction = 'to' | 'from';
const directionOptions: ChoiceOption<Direction>[] = [
  { value: 'to', label: 'De mi biblioteca a una plantilla' },
  { value: 'from', label: 'De una plantilla a la mía' },
];
const direction = ref<Direction>('to');
const squadId = ref<string | null>(null);
const squadOptions = computed<ChoiceOption<string>[]>(() =>
  props.squads.map((s) => ({ value: s.id, label: `${s.teamShortName} · ${s.seasonLabel}`, title: `${s.teamName} · ${s.competitionName}` })),
);
const squad = computed(() => props.squads.find((s) => s.id === squadId.value) ?? null);

const squadExercises = shallowRef<ExerciseDto[]>([]);
const loadingSquad = ref(false);
const selected = ref<string[]>([]);
const busy = ref(false);
const error = ref<string | null>(null);

const source = computed(() => (direction.value === 'to' ? props.mine : squadExercises.value));
const sorted = computed(() => [...source.value].sort((a, b) => a.typeLabel.localeCompare(b.typeLabel, 'es') || a.name.localeCompare(b.name, 'es')));
const allSelected = computed(() => source.value.length > 0 && selected.value.length === source.value.length);

watch(() => props.open, (open) => {
  if (!open) return;
  direction.value = 'to';
  squadId.value = props.squads[0]?.id ?? null;
  selected.value = [];
  error.value = null;
});

// Al traer de una plantilla, su biblioteca; al cambiar de sentido o de plantilla, la elección empieza de cero.
watch([direction, squadId, () => props.open], async ([dir, id, open]) => {
  selected.value = [];
  if (!open || dir !== 'from' || !id) return;
  loadingSquad.value = true;
  error.value = null;
  try {
    squadExercises.value = await api.trainings.exercises(id);
  } catch (e) {
    squadExercises.value = [];
    error.value = errorMessage(e);
  } finally {
    loadingSquad.value = false;
  }
});

function toggle(id: string) {
  selected.value = selected.value.includes(id) ? selected.value.filter((x) => x !== id) : [...selected.value, id];
}
function toggleAll() {
  selected.value = allSelected.value ? [] : source.value.map((e) => e.id);
}

async function copy() {
  if (!squad.value || selected.value.length === 0) return;
  busy.value = true;
  error.value = null;
  try {
    const body = { squadId: squad.value.id, exerciseIds: selected.value };
    const toSquad = direction.value === 'to';
    const copied = toSquad ? await api.personal.copyToSquad(body) : await api.personal.copyFromSquad(body);
    emit('copied', { toSquad, squadName: `${squad.value.teamName} · ${squad.value.seasonLabel}`, copied });
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Modal :open="open" title="Copiar ejercicios" size="lg" @close="emit('close')">
    <div class="space-y-4">
      <Alert v-if="error" kind="error">{{ error }}</Alert>
      <ChoiceToggle v-model="direction" :options="directionOptions" label="Sentido de la copia" min-item="13rem" />
      <div v-if="squads.length > 1">
        <p class="label">Plantilla</p>
        <ChoiceToggle v-model="squadId" :options="squadOptions" label="Plantilla" min-item="9rem" />
      </div>
      <p v-else-if="squad" class="text-sm text-slate-600">Plantilla: <strong class="text-slate-900">{{ squad.teamName }}</strong> · {{ squad.seasonLabel }}</p>

      <Spinner v-if="loadingSquad" />
      <EmptyState v-else-if="source.length === 0" icon="book-open" compact>
        {{ direction === 'to' ? 'Tu biblioteca está vacía: crea algún ejercicio primero.' : 'La biblioteca de esa plantilla está vacía.' }}
      </EmptyState>
      <div v-else>
        <div class="mb-2 flex items-center justify-between gap-2">
          <p class="text-sm text-slate-600">{{ selected.length }} de {{ source.length }} elegidos</p>
          <button type="button" class="btn-ghost btn-sm" @click="toggleAll">{{ allSelected ? 'Quitar todos' : 'Elegir todos' }}</button>
        </div>
        <ul class="max-h-80 space-y-1.5 overflow-y-auto pr-1">
          <li v-for="e in sorted" :key="e.id">
            <label class="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 transition" :class="selected.includes(e.id) ? 'border-brand-500 bg-brand-500/5' : 'border-line hover:bg-surface-2'">
              <input type="checkbox" class="h-4 w-4 shrink-0 accent-brand-500" :checked="selected.includes(e.id)" @change="toggle(e.id)" />
              <span class="grid h-7 w-7 shrink-0 place-items-center rounded-md" :class="exerciseTypeStyle[e.type].chip"><Icon :icon="exerciseTypeStyle[e.type].icon" class="h-3 w-3" /></span>
              <span class="min-w-0 flex-1">
                <span class="block break-words text-sm font-medium text-slate-900">{{ e.name }}</span>
                <span class="block text-xs text-slate-500">{{ e.typeLabel }} · {{ formatDurationMinutes(e.durationMinutes) }}</span>
              </span>
            </label>
          </li>
        </ul>
      </div>
      <p class="text-xs text-slate-500">Los que ya están en la biblioteca de destino (mismo nombre y tipo) no se repiten. Cada copia va por su cuenta: cambiar una no toca la otra.</p>
    </div>

    <template #footer>
      <div class="flex flex-wrap justify-end gap-2">
        <button type="button" class="btn-ghost" @click="emit('close')">Cancelar</button>
        <button type="button" class="btn-primary" v-busy="busy" :disabled="busy || !squad || selected.length === 0" @click="copy">
          {{ selected.length === 1 ? 'Copiar 1 ejercicio' : `Copiar ${selected.length} ejercicios` }}
        </button>
      </div>
    </template>
  </Modal>
</template>
