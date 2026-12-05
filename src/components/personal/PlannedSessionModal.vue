<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import TrainingItemsEditor from '@/components/trainings/TrainingItemsEditor.vue';
import Alert from '@/components/ui/Alert.vue';
import Modal from '@/components/ui/Modal.vue';
import SearchSelect, { type SelectOption } from '@/components/ui/SearchSelect.vue';
import { confirmDialog } from '@/composables/useConfirm';
import type { ExerciseDto, PlannedSessionDto, PlannedSessionRequest, TrainingCatalogDto, TrainingItemInput, TrainingKind } from '@/types/api';
import { formatDurationMinutes, toDateKey } from '@/utils/format';

/**
 * Planificar una sesión del cuaderno del técnico, o cambiarla: tipo, día y hora, lugar, notas y sus ejercicios (de su
 * biblioteca o sueltos). Sin plantilla, sin jugadores y sin citación: nadie recibe nada. Con ejercicios, dura lo que
 * suman; se puede cambiar también después de la fecha.
 */
const props = defineProps<{
  open: boolean;
  /** La que se cambia; null para una nueva. */
  session: PlannedSessionDto | null;
  /** Día propuesto (YYYY-MM-DD) para una nueva, el pulsado en el calendario. */
  date: string | null;
  /** Hora propuesta (HH:mm), la del hueco pulsado en las vistas por horas. */
  time?: string | null;
  library: ExerciseDto[];
  catalog: TrainingCatalogDto | null;
}>();
const emit = defineEmits<{ close: []; saved: [session: PlannedSessionDto]; deleted: [id: string] }>();

const form = ref({ kind: 'Season' as TrainingKind, title: '', date: '', time: '19:30', durationMinutes: 90, location: '', notes: '' });
const items = ref<TrainingItemInput[]>([]);
let originalItems = '[]';
const busy = ref(false);
const error = ref<string | null>(null);

const kindOptions = computed<SelectOption[]>(() => (props.catalog?.kinds ?? []).map((k) => ({ value: k.kind, label: k.label, hint: k.description })));
const exerciseTypes = computed(() => props.catalog?.exerciseTypes ?? []);
const minMinutes = computed(() => props.catalog?.minDurationMinutes ?? 15);
const maxMinutes = computed(() => props.catalog?.maxDurationMinutes ?? 300);

const plannedMinutes = computed(() => items.value.reduce((sum, i) => sum + (i.durationMinutes || 0), 0));
const fromExercises = computed(() => items.value.length > 0);
const duration = computed(() => (fromExercises.value ? plannedMinutes.value : Number(form.value.durationMinutes) || 0));

const pad = (n: number) => String(n).padStart(2, '0');
const toItemInput = (i: PlannedSessionDto['items'][number]): TrainingItemInput => ({
  exerciseId: i.exerciseId,
  name: i.name,
  type: i.type,
  durationMinutes: i.durationMinutes,
  notes: i.notes,
  positions: [...i.positions],
});

watch(() => props.open, (open) => {
  if (!open) return;
  error.value = null;
  const s = props.session;
  if (s) {
    const start = new Date(s.startsAt);
    form.value = {
      kind: s.kind,
      title: s.title,
      date: toDateKey(start),
      time: `${pad(start.getHours())}:${pad(start.getMinutes())}`,
      durationMinutes: s.durationMinutes,
      location: s.location ?? '',
      notes: s.notes ?? '',
    };
    items.value = s.items.map(toItemInput);
  } else {
    form.value = { kind: 'Season', title: '', date: props.date ?? toDateKey(new Date()), time: props.time ?? '19:30', durationMinutes: 90, location: '', notes: '' };
    items.value = [];
  }
  originalItems = JSON.stringify(items.value);
  // immediate: la ventana se monta la primera vez que se abre (useLazyMount), ya abierta.
}, { immediate: true });

const missing = computed(() => ({
  date: !form.value.date,
  time: !form.value.time,
  duration: duration.value < minMinutes.value || duration.value > maxMinutes.value,
}));

const blockers = computed(() => {
  const list: { text: string; field?: string }[] = [];
  if (!form.value.date) list.push({ text: 'Falta el día.', field: 'ps-date' });
  if (!form.value.time) list.push({ text: 'Falta la hora.', field: 'ps-time' });
  if (missing.value.duration) {
    const range = `entre ${formatDurationMinutes(minMinutes.value)} y ${formatDurationMinutes(maxMinutes.value)}`;
    list.push(fromExercises.value
      ? { text: `Los ejercicios suman ${formatDurationMinutes(duration.value)} y una sesión tiene que durar ${range}: ajusta sus minutos.` }
      : { text: `La duración tiene que estar ${range}.`, field: 'ps-minutes' });
  }
  const unnamed = items.value.flatMap((item, i) => (item.name.trim() ? [] : [i + 1]));
  if (unnamed.length === 1) list.push({ text: `El ejercicio ${unnamed[0]} no tiene descripción.` });
  else if (unnamed.length > 1) list.push({ text: `Los ejercicios ${unnamed.slice(0, -1).join(', ')} y ${unnamed[unnamed.length - 1]} no tienen descripción.` });
  return list;
});
const action = computed(() => (props.session ? 'guardar los cambios' : 'planificar la sesión'));

async function goTo(field: string | undefined) {
  if (!field) return;
  await nextTick();
  const el = document.getElementById(field);
  el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el?.focus({ preventScroll: true });
}

async function submit() {
  if (blockers.value.length > 0) return;
  busy.value = true;
  error.value = null;
  const cleanItems = items.value.map((i) => ({ ...i, name: i.name.trim(), notes: i.notes?.trim() || null }));
  const body: PlannedSessionRequest = {
    kind: form.value.kind,
    title: form.value.title.trim() || null,
    startsAt: new Date(`${form.value.date}T${form.value.time || '00:00'}`).toISOString(),
    durationMinutes: duration.value,
    location: form.value.location.trim() || null,
    notes: form.value.notes.trim() || null,
    items: props.session ? null : cleanItems,
  };
  try {
    let saved: PlannedSessionDto;
    if (props.session) {
      saved = await api.personal.updatePlanned(props.session.id, body);
      if (JSON.stringify(items.value) !== originalItems) saved = await api.personal.setPlannedItems(props.session.id, cleanItems);
    } else {
      saved = await api.personal.plan(body);
    }
    emit('saved', saved);
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}

async function remove() {
  const s = props.session;
  if (!s) return;
  const ok = await confirmDialog({ title: `Borrar «${s.title}»`, message: 'La sesión desaparece de tu agenda; los ejercicios de tu biblioteca siguen ahí.', confirmLabel: 'Borrar', danger: true });
  if (!ok) return;
  busy.value = true;
  error.value = null;
  try {
    await api.personal.deletePlanned(s.id);
    emit('deleted', s.id);
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Modal :open="open" :title="session ? 'Sesión planificada' : 'Nueva sesión propia'" size="xl" @close="emit('close')">
    <form id="planned-session" class="space-y-5" @submit.prevent="submit">
      <Alert v-if="error" kind="error">{{ error }}</Alert>

      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label class="label" for="ps-kind">Tipo</label>
          <SearchSelect id="ps-kind" v-model="form.kind" :options="kindOptions" />
        </div>
        <div>
          <label class="label" for="ps-title">Título</label>
          <input id="ps-title" v-model="form.title" type="text" maxlength="120" class="input" placeholder="Si lo dejas vacío, el tipo" />
        </div>
        <div class="@container sm:col-span-2">
          <div class="grid grid-cols-2 gap-2 @sm:grid-cols-[1fr_6rem_6rem]">
            <div class="col-span-2 @sm:col-span-1">
              <label class="label" for="ps-date">Día</label>
              <input id="ps-date" v-model="form.date" type="date" class="input" :class="{ 'border-danger ring-1 ring-danger/40': missing.date }" :aria-invalid="missing.date" />
            </div>
            <div>
              <label class="label" for="ps-time">Hora</label>
              <input id="ps-time" v-model="form.time" type="time" class="input px-2" :class="{ 'border-danger ring-1 ring-danger/40': missing.time }" :aria-invalid="missing.time" />
            </div>
            <div>
              <label class="label" for="ps-minutes">Minutos</label>
              <input
                v-if="fromExercises"
                id="ps-minutes"
                :value="plannedMinutes"
                type="number"
                readonly
                tabindex="-1"
                class="input cursor-default bg-surface-2 px-2 font-semibold tabular-nums"
                :class="{ 'border-danger ring-1 ring-danger/40': missing.duration }"
                title="La suma de los minutos de los ejercicios"
              />
              <input
                v-else
                id="ps-minutes"
                v-model.number="form.durationMinutes"
                type="number"
                :min="minMinutes"
                :max="maxMinutes"
                class="input px-2"
                :class="{ 'border-danger ring-1 ring-danger/40': missing.duration }"
              />
            </div>
          </div>
          <p class="mt-1 text-xs text-slate-500">
            <template v-if="fromExercises">
              <Icon icon="clock" class="mr-1 h-3 w-3 text-accent-400" />Dura <strong class="text-slate-700">{{ formatDurationMinutes(plannedMinutes) }}</strong>: la suma de
              {{ items.length === 1 ? 'su ejercicio' : `sus ${items.length} ejercicios` }}.
            </template>
            <template v-else>Sin ejercicios, pon tú los minutos. En cuanto añadas uno, la duración será la suma de los ejercicios.</template>
          </p>
        </div>
        <div>
          <label class="label" for="ps-location">Lugar</label>
          <input id="ps-location" v-model="form.location" type="text" maxlength="150" class="input" placeholder="Campo, pabellón…" />
        </div>
        <div>
          <label class="label" for="ps-notes">Notas</label>
          <input id="ps-notes" v-model="form.notes" type="text" maxlength="2000" class="input" placeholder="Lo que quieras recordar" />
        </div>
      </div>

      <p class="text-xs text-slate-500"><Icon icon="lock" class="mr-1 h-3 w-3 text-accent-400" />Es tu cuaderno: nadie recibe citación ni ve esta sesión.</p>

      <div>
        <h3 class="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Ejercicios</h3>
        <TrainingItemsEditor v-model="items" :library="library" :exercise-types="exerciseTypes" :max-items="catalog?.maxItems ?? 40" />
      </div>
    </form>

    <template #footer>
      <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div v-if="blockers.length" class="rounded-lg border border-warning-line bg-warning-soft px-3 py-2 text-xs text-warning-strong sm:max-w-md" role="status" aria-live="polite">
          <p class="font-semibold"><Icon icon="triangle-exclamation" class="mr-1 h-3 w-3" />Aún no se puede {{ action }}:</p>
          <ul class="mt-1 list-disc space-y-0.5 pl-4">
            <li v-for="blocker in blockers" :key="blocker.text">
              <button v-if="blocker.field" type="button" class="text-left underline decoration-dotted underline-offset-2 hover:decoration-solid" @click="goTo(blocker.field)">{{ blocker.text }}</button>
              <span v-else>{{ blocker.text }}</span>
            </li>
          </ul>
        </div>
        <button v-else-if="session" type="button" class="btn-ghost-danger self-start px-2.5" :disabled="busy" @click="remove">
          <Icon icon="trash" class="mr-1.5 h-3.5 w-3.5" />Borrar
        </button>
        <span v-else class="hidden sm:block" />
        <div class="flex shrink-0 flex-wrap justify-end gap-2">
          <button type="button" class="btn-ghost" @click="emit('close')">Cancelar</button>
          <button
            type="submit"
            form="planned-session"
            class="btn-primary"
            v-busy="busy"
            :disabled="busy || blockers.length > 0"
            :title="blockers.length ? `Aún no se puede ${action}: ${blockers.map((b) => b.text).join(' ')}` : undefined"
          >
            {{ session ? 'Guardar cambios' : 'Planificar la sesión' }}
          </button>
        </div>
      </div>
    </template>
  </Modal>
</template>
