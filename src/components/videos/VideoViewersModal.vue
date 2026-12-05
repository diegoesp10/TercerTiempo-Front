<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import FitBox from '@/components/ui/FitBox.vue';
import Modal from '@/components/ui/Modal.vue';
import type { SelectOption } from '@/components/ui/SearchSelect.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import SortPicker from '@/components/ui/SortPicker.vue';
import Spinner from '@/components/ui/Spinner.vue';
import { useSort } from '@/composables/useSort';
import type { MatchVideoDto, VideoViewerDto } from '@/types/api';
import { accountTypeLabels, formatKickoff, formatNumber, formatViews } from '@/utils/format';

// Quién ha visto un vídeo, la primera y la última vez y cuántas veces: solo para quien lo subió y el club del equipo (la
// API no se lo da a nadie más). Cada persona cuenta una vez en el contador; volver a verlo pasada media hora suma una vez
// más en «Veces». Lo que ven quien lo subió y el club no cuenta. Se pide cada vez que se abre la ventana.
const props = defineProps<{ open: boolean; video: MatchVideoDto }>();
const emit = defineEmits<{ close: []; counted: [views: number] }>();

const viewers = shallowRef<VideoViewerDto[]>([]);
const views = ref<number | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);

let request = 0;
async function load() {
  const mine = ++request;
  loading.value = true;
  error.value = null;
  try {
    const result = await api.videos.viewers(props.video.id);
    if (mine !== request) return;
    viewers.value = result.viewers;
    views.value = result.views;
    emit('counted', result.views);
  } catch (e) {
    if (mine === request) error.value = errorMessage(e);
  } finally {
    if (mine === request) loading.value = false;
  }
}

watch(
  () => [props.open, props.video.id] as const,
  ([open], before) => {
    request++;
    if (!open) return;
    // Otro vídeo: no se enseña ni un momento la lista del anterior.
    if (before && before[1] !== props.video.id) {
      viewers.value = [];
      views.value = null;
    }
    void load();
  },
  { immediate: true },
);

type SortKey = 'name' | 'first' | 'last' | 'times';
const { sorted, sortBy, state, sortKey, sortDesc } = useSort<VideoViewerDto, SortKey>(
  viewers,
  {
    name: (v) => v.name,
    first: (v) => Date.parse(v.firstViewedAt),
    last: (v) => Date.parse(v.lastViewedAt),
    times: (v) => v.times,
  },
  'last',
  { ascendingFirst: ['name'] },
);
const sortOptions: SelectOption[] = [
  { value: 'last', label: 'Última vez' },
  { value: 'first', label: 'Primera vez' },
  { value: 'times', label: 'Veces' },
  { value: 'name', label: 'Persona' },
];

// Como las tablas de pases: en ancho, tabla; apretada, menos relleno y letra pequeña; si ni así cabe, cada persona es un
// bloque con sus datos uno debajo de otro y el orden se elige en «Ordenar por». Nunca se desplaza de lado.
// La última columna se ordena: con last:pr-1 la zona de clic de su botón no sobresale de la caja (FitBox la mediría).
const steps = [[], ['tight'], ['stacked']] as const;
const t = {
  box: 'group/viewers overflow-x-hidden data-[stacked]:overflow-x-auto',
  picker: 'hidden border-b border-slate-100 pb-2 group-data-[stacked]/viewers:flex',
  table: 'min-w-full text-sm group-data-[stacked]/viewers:block group-data-[tight]/viewers:text-xs',
  head: 'text-xs text-slate-500 group-data-[stacked]/viewers:hidden',
  th: 'px-2 py-2 text-left first:pl-0 last:pr-1 group-data-[tight]/viewers:px-1',
  body: 'divide-y divide-slate-100 group-data-[stacked]/viewers:block',
  row: 'align-top group-data-[stacked]/viewers:block group-data-[stacked]/viewers:py-3',
  td: 'px-2 py-2 first:pl-0 last:pr-1 group-data-[tight]/viewers:px-1 group-data-[stacked]/viewers:block group-data-[stacked]/viewers:px-0 group-data-[stacked]/viewers:py-0.5',
  // El nombre tiene un mínimo: antes que partirlo en cuatro renglones, a bloques.
  name: 'min-w-[10rem] group-data-[tight]/viewers:min-w-[8rem] group-data-[stacked]/viewers:min-w-0',
  date: 'whitespace-nowrap text-slate-700 group-data-[stacked]/viewers:whitespace-normal',
  // Rótulo de cada dato cuando la fila va en bloque (en la tabla lo dice la cabecera).
  label: 'hidden text-xs text-slate-500 group-data-[stacked]/viewers:inline',
} as const;
</script>

<template>
  <Modal :open="open" :title="`Quién ha visto ${video.title}`" @close="emit('close')">
    <template #header>
      <div class="min-w-0">
        <h2 class="text-lg font-bold text-slate-900">Quién lo ha visto</h2>
        <p class="break-words text-xs text-slate-500">{{ video.title }}</p>
      </div>
    </template>

    <p class="text-sm font-semibold text-slate-900">
      <Icon icon="eye" class="mr-1.5 h-3.5 w-3.5 text-slate-400" />{{ views === null ? 'Contando…' : formatViews(views) }}
    </p>
    <p class="mt-1 text-xs text-slate-500">
      Cuenta a cada persona una vez, cuando lleva unos segundos viéndolo; si vuelve a verlo pasada media hora, se suma en
      «Veces». No cuentan quien lo subió ni el club del equipo. «Con pase» es alguien de fuera de la plantilla que lo vio con
      un pase de este partido.
    </p>

    <Alert v-if="error" kind="error" class="mt-4">
      {{ error }}
      <button type="button" class="btn-ghost btn-sm ml-1 px-2 py-0.5" @click="load">Reintentar</button>
    </Alert>
    <Spinner v-else-if="loading && views === null" class="mt-4" />
    <div v-else-if="viewers.length === 0" class="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-line bg-surface-2 px-4 py-5 text-sm text-slate-500">
      <Icon icon="eye-slash" class="h-5 w-5 shrink-0 text-slate-400" />
      <p>Todavía no lo ha visto nadie.</p>
    </div>

    <FitBox v-else :steps="steps" :class="t.box" class="mt-4">
      <SortPicker
        :class="t.picker"
        :options="sortOptions"
        :sort-key="sortKey"
        :sort-desc="sortDesc"
        :kinds="{ name: 'text', first: 'date', last: 'date' }"
        label="Columna por la que se ordena quién lo ha visto"
        @sort="sortBy"
      />
      <table :class="t.table">
        <thead :class="t.head">
          <tr>
            <SortHeader :class="t.th" label="Persona" v-bind="state('name')" @sort="sortBy('name')" />
            <SortHeader :class="t.th" label="Primera vez" v-bind="state('first')" @sort="sortBy('first')" />
            <SortHeader :class="t.th" label="Última vez" v-bind="state('last')" @sort="sortBy('last')" />
            <SortHeader :class="t.th" label="Veces" title="Veces que lo ha visto: cuenta otra vez pasada media hora desde la última" v-bind="state('times')" @sort="sortBy('times')" />
          </tr>
        </thead>
        <tbody :class="t.body">
          <tr v-for="v in sorted" :key="`${v.kind}|${v.name}|${v.firstViewedAt}`" :class="t.row">
            <td :class="[t.td, t.name]">
              <p class="break-words font-medium text-slate-900">{{ v.name }}</p>
              <p class="text-xs text-slate-500">
                {{ accountTypeLabels[v.kind] }}
                <Badge v-if="v.viaPass" tone="blue" class="ml-1"><Icon icon="ticket" class="mr-1 h-2.5 w-2.5" />Con pase</Badge>
              </p>
            </td>
            <td :class="[t.td, t.date]"><span :class="t.label">Primera vez: </span>{{ formatKickoff(v.firstViewedAt) }}</td>
            <td :class="[t.td, t.date]"><span :class="t.label">Última vez: </span>{{ formatKickoff(v.lastViewedAt) }}</td>
            <td :class="t.td" class="font-figures tabular-nums text-slate-900">
              <span :class="t.label" class="font-sans">Veces: </span>{{ formatNumber(v.times, 0) }}
            </td>
          </tr>
        </tbody>
      </table>
    </FitBox>
  </Modal>
</template>
