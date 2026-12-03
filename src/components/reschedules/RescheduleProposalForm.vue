<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { toDateKey } from '@/utils/format';
import { toInstant } from './reschedule';

/**
 * Otra fecha y hora para el partido, con el motivo (opcional). Sale con la hora que tiene ahora el partido; la fecha
 * tiene que ser posterior a este momento y distinta de la que ya tiene.
 */
// Un partido aplazado puede volver a su fecha de antes: entonces no se compara con la que tenía.
const props = defineProps<{ currentKickoffAt: string; postponed?: boolean; busy: boolean; submitLabel: string; title: string }>();
const emit = defineEmits<{ submit: [kickoffAt: string, message: string | null]; cancel: [] }>();

const current = new Date(props.currentKickoffAt);
const form = reactive({
  date: '',
  time: `${String(current.getHours()).padStart(2, '0')}:${String(current.getMinutes()).padStart(2, '0')}`,
  message: '',
});
const tried = ref(false);
const today = toDateKey(new Date());
const maxDay = toDateKey(new Date(Date.now() + 365 * 86_400_000));

const problem = computed(() => {
  if (!form.date || !form.time) return 'Elige la fecha y la hora nuevas.';
  const at = new Date(`${form.date}T${form.time}`).getTime();
  if (Number.isNaN(at)) return 'Elige la fecha y la hora nuevas.';
  if (at <= Date.now()) return 'La fecha y la hora nuevas tienen que ser posteriores a este momento.';
  if (!props.postponed && Math.abs(at - current.getTime()) < 60_000) return 'Esa es la fecha y la hora que ya tiene el partido.';
  return null;
});

function submit() {
  tried.value = true;
  if (problem.value || props.busy) return;
  emit('submit', toInstant(form.date, form.time), form.message.trim() || null);
}
</script>

<template>
  <form class="rounded-xl border border-line bg-surface-2 p-4" @submit.prevent="submit">
    <h3 class="text-sm font-semibold text-slate-900">{{ title }}</h3>
    <div class="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,8rem)] gap-3">
      <label class="block min-w-0">
        <span class="label">Fecha</span>
        <input v-model="form.date" type="date" class="input" :min="today" :max="maxDay" required :aria-invalid="tried && !form.date" />
      </label>
      <label class="block min-w-0">
        <span class="label">Hora</span>
        <input v-model="form.time" type="time" class="input px-2" required :aria-invalid="tried && !form.time" />
      </label>
    </div>
    <label class="mt-3 block">
      <span class="label">Motivo o mensaje <span class="font-normal text-slate-500">(opcional)</span></span>
      <textarea v-model="form.message" rows="2" maxlength="1000" class="input resize-y" placeholder="Por ejemplo: tenemos varios lesionados ese fin de semana" />
    </label>
    <p v-if="tried && problem" class="field-error mt-2">{{ problem }}</p>
    <div class="mt-3 flex flex-wrap justify-end gap-2">
      <button type="button" class="btn-ghost btn-sm" :disabled="busy" @click="emit('cancel')">Cancelar</button>
      <button type="submit" class="btn-primary btn-sm" :disabled="busy">
        <Icon :icon="busy ? 'spinner' : 'paper-plane'" :spin="busy" class="mr-1.5 h-3 w-3" />{{ submitLabel }}
      </button>
    </div>
  </form>
</template>
