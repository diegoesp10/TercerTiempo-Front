<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import InfoTip from '@/components/ui/InfoTip.vue';
import Modal from '@/components/ui/Modal.vue';
import { OWN_MATCH_KINDS, fixtureName } from '@/components/attendance/ownMatch';
import { confirmDialog } from '@/composables/useConfirm';
import type { ClubAttendanceTeamDto, MatchAttendanceDto, OwnMatchKind } from '@/types/attendance';
import { toDateKey } from '@/utils/format';

// Añadir o cambiar un partido propio del club: los que no trae la liga (un amistoso, uno de copa, un torneo...), para
// llevar su taquilla como la de cualquier partido en casa. Con su taquilla abierta no se cambia ni se borra.
const props = defineProps<{ open: boolean; match: MatchAttendanceDto | null; teams: ClubAttendanceTeamDto[]; teamId: string }>();
const emit = defineEmits<{ close: []; saved: [row: MatchAttendanceDto]; removed: [name: string] }>();

const MAX_NAME = 80;
const MAX_VENUE = 200;
const DAYS_AROUND = 365;
const pad = (n: number) => String(n).padStart(2, '0');
const dayFromToday = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toDateKey(d);
};

// Lo que se escribe como nombre según el tipo: en la copa, la competición y la ronda; en un torneo, cómo se llama.
const TITLE_HINTS: Record<OwnMatchKind, string> = {
  Friendly: 'Trofeo de las fiestas...',
  Cup: 'Copa Federación, octavos...',
  Tournament: 'Torneo de Navidad...',
  Other: 'Partido benéfico, fiesta del club...',
};

const own = computed(() => props.match?.own ?? null);
const locked = computed(() => !!props.match?.isOpen);
const form = reactive({ kind: 'Friendly' as OwnMatchKind, teamId: '', opponent: '', title: '', date: '', time: '18:00', venue: '' });
const range = reactive({ min: '', max: '' });
const tried = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    tried.value = false;
    error.value = null;
    range.min = dayFromToday(-DAYS_AROUND);
    range.max = dayFromToday(DAYS_AROUND);
    const current = own.value;
    if (current) {
      const at = new Date(current.kickoffAt);
      Object.assign(form, {
        kind: current.kind,
        teamId: current.teamId,
        opponent: current.opponent ?? '',
        title: current.title ?? '',
        date: toDateKey(at),
        time: `${pad(at.getHours())}:${pad(at.getMinutes())}`,
        venue: current.venue ?? '',
      });
      return;
    }
    Object.assign(form, { kind: 'Friendly', teamId: props.teamId || props.teams[0]?.teamId || '', opponent: '', title: '', date: toDateKey(new Date()), time: '18:00', venue: '' });
  },
  { immediate: true },
);

const missing = computed(() => ({
  name: tried.value && !form.opponent.trim() && !form.title.trim(),
  date: tried.value && (!form.date || form.date < range.min || form.date > range.max),
  time: tried.value && !form.time,
}));

async function save() {
  tried.value = true;
  if (!form.teamId) return void (error.value = 'El club todavía no tiene equipos: el partido tiene que ser de uno de ellos.');
  if (missing.value.name) return void (error.value = 'Pon contra quién se juega o, si no hay rival (un torneo, una fiesta...), cómo se llama.');
  if (missing.value.date) return void (error.value = 'Elige el día: entre hace un año y dentro de un año.');
  if (missing.value.time) return void (error.value = 'Falta la hora del partido.');
  busy.value = true;
  error.value = null;
  const body = {
    teamId: form.teamId,
    kind: form.kind,
    opponent: form.opponent.trim() || null,
    title: form.title.trim() || null,
    kickoffAt: new Date(`${form.date}T${form.time}`).toISOString(),
    venue: form.venue.trim() || null,
  };
  try {
    emit('saved', own.value ? await api.attendance.updateOwn(own.value.id, body) : await api.attendance.createOwn(body));
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}

async function remove() {
  const m = props.match;
  if (!m?.own) return;
  const name = fixtureName(m.match, m.own);
  const ok = await confirmDialog({
    title: 'Borrar el partido',
    message:
      m.recorded || m.prepared
        ? `Se borra ${name} con su taquilla: las personas, las entradas, las notas y el enlace de la puerta. No se puede deshacer.`
        : `Se borra ${name}. No se puede deshacer.`,
    confirmLabel: 'Borrar',
    danger: true,
  });
  if (!ok) return;
  busy.value = true;
  error.value = null;
  try {
    await api.attendance.removeOwn(m.own.id);
    emit('removed', name);
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Modal :open="open" :title="own ? 'Editar el partido' : 'Añadir partido'" size="md" @close="emit('close')">
    <form id="own-match-form" class="space-y-4" novalidate @submit.prevent="save">
      <p class="flex items-start gap-1.5 text-sm text-slate-600">
        <span class="min-w-0">Un partido en casa que no trae la liga: un amistoso, uno de copa, un torneo...</span>
        <InfoTip class="-my-1 shrink-0" label="Para qué sirve un partido añadido">
          No cuenta en la clasificación ni en las estadísticas: es solo para su taquilla, que va como la de cualquier partido
          en casa. Se preparan las entradas, se abre el día del partido (también con el enlace para la puerta) o se apunta a
          mano después. Se puede cambiar o borrar mientras su taquilla no esté abierta.
        </InfoTip>
      </p>
      <Alert v-if="locked" kind="warning">La taquilla de este partido está abierta: ciérrala antes de cambiar o borrar el partido.</Alert>
      <Alert v-if="error" kind="error">{{ error }}</Alert>

      <!-- min-w-0: un fieldset no encoge por debajo de su contenido y en 280 px se saldría de la ventana. -->
      <fieldset :disabled="locked || busy" class="min-w-0 space-y-4">
        <div>
          <span class="label">Tipo</span>
          <ChoiceToggle v-model="form.kind" :options="OWN_MATCH_KINDS" label="Tipo de partido" />
        </div>

        <label v-if="teams.length > 1" class="block">
          <span class="label">Equipo que juega en casa</span>
          <select v-model="form.teamId" class="input w-full">
            <option v-for="t in teams" :key="t.teamId" :value="t.teamId">{{ t.teamName }}</option>
          </select>
        </label>

        <div class="@container">
          <div class="grid grid-cols-1 gap-3 @md:grid-cols-2">
            <label class="block min-w-0">
              <span class="label">Rival</span>
              <input v-model="form.opponent" type="text" :maxlength="MAX_NAME" class="input w-full" :aria-invalid="missing.name" placeholder="Contra quién se juega" />
            </label>
            <label class="block min-w-0">
              <span class="label">Nombre</span>
              <input v-model="form.title" type="text" :maxlength="MAX_NAME" class="input w-full" :aria-invalid="missing.name" :placeholder="TITLE_HINTS[form.kind]" />
            </label>
          </div>
          <p class="mt-1 text-xs text-slate-500">Basta con uno de los dos: sin rival, el partido sale con su nombre.</p>
        </div>

        <div class="@container">
          <div class="grid grid-cols-1 gap-3 @[17rem]:grid-cols-[minmax(0,1fr)_minmax(0,7rem)]">
            <label class="block min-w-0">
              <span class="label">Día</span>
              <input v-model="form.date" type="date" :min="range.min" :max="range.max" class="input w-full min-w-0" :aria-invalid="missing.date" />
            </label>
            <label class="block min-w-0">
              <span class="label">Hora</span>
              <input v-model="form.time" type="time" class="input w-full min-w-0 px-2" :aria-invalid="missing.time" />
            </label>
          </div>
        </div>

        <label class="block">
          <span class="label">Campo</span>
          <input v-model="form.venue" type="text" :maxlength="MAX_VENUE" class="input w-full" placeholder="Si no es el de siempre" />
        </label>
      </fieldset>
    </form>

    <template #footer>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <button v-if="own" type="button" class="btn-ghost-danger mr-auto" :disabled="busy || locked" @click="remove"><Icon icon="trash" class="mr-1.5 h-3 w-3" />Borrar</button>
        <button type="button" class="btn-ghost" :disabled="busy" @click="emit('close')">Cancelar</button>
        <button type="submit" form="own-match-form" class="btn-primary" v-busy="busy" :disabled="busy || locked">{{ own ? 'Guardar' : 'Añadir el partido' }}</button>
      </div>
    </template>
  </Modal>
</template>
