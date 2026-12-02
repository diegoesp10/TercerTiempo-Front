<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref, shallowRef } from 'vue';
import { api } from '@/api';
import { adminApi } from '@/api/admin';
import { ApiError, errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import type { ChoiceOption } from '@/components/ui/choice';
import FitBox from '@/components/ui/FitBox.vue';
import Modal from '@/components/ui/Modal.vue';
import SearchSelect, { type SelectOption } from '@/components/ui/SearchSelect.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import SortPicker from '@/components/ui/SortPicker.vue';
import Spinner from '@/components/ui/Spinner.vue';
import StatCard from '@/components/ui/StatCard.vue';
import { confirmDialog } from '@/composables/useConfirm';
import { useSort } from '@/composables/useSort';
import type { AdminVideoDto, AdminVideosDto, VideoAnalysisState, VideoStatus, VideoStorageCheckDto } from '@/types/api';
import { formatBytes, formatDate, formatKickoff, formatMinutes, videoPartLabels, videoStatusLabels, type Tone } from '@/utils/format';

const VideoPlayer = defineAsyncComponent(() => import('@/components/videos/VideoPlayer.vue'));

/**
 * «Vídeos» del administrador: todos los vídeos de la web con su club, quién los subió, lo que ocupan y dónde está cada
 * archivo (el disco del servidor o Cloudflare R2), con su reproductor. Y la revisión del almacén: archivos sin vídeo
 * (sobrantes, que se pueden borrar pasadas 24 horas) y vídeos cuyo archivo falta. Todo lo sirve el servicio de vídeo.
 */
const props = defineProps<{ token: string }>();
const emit = defineEmits<{ unauthorized: [] }>();

const data = shallowRef<AdminVideosDto | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);

function fail(e: unknown, target = error) {
  if (e instanceof ApiError && e.status === 401) emit('unauthorized');
  else target.value = errorMessage(e);
}

async function load() {
  loading.value = true;
  error.value = null;
  try {
    data.value = await adminApi.videos(props.token);
  } catch (e) {
    fail(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const storageLabel = computed(() => {
  const storage = data.value?.storage ?? check.value?.storage;
  if (!storage) return null;
  return storage.provider === 'r2' ? { icon: 'cloud', title: 'Cloudflare R2', place: `bucket ${storage.location}` } : { icon: 'database', title: 'Disco del servidor', place: storage.location };
});

// --- Filtros ---
const NO_CLUB = '__none__';
const clubFilter = ref<string | null>(null);
type StatusFilter = 'all' | 'ready' | 'working' | 'failed';
const statusFilter = ref<StatusFilter>('all');
const inStatus = (status: VideoStatus, f: StatusFilter) =>
  f === 'all' || (f === 'ready' ? status === 'Ready' : f === 'working' ? status === 'Uploaded' || status === 'Processing' : status === 'Failed');

const videos = computed(() => data.value?.videos ?? []);
const clubOptions = computed<SelectOption[]>(() => {
  const names = [...new Set(videos.value.map((v) => v.clubName).filter((n): n is string => !!n))].sort((a, b) => a.localeCompare(b, 'es'));
  const options: SelectOption[] = names.map((name) => ({ value: name, label: name }));
  if (videos.value.some((v) => !v.clubName)) options.push({ value: NO_CLUB, label: 'Equipos sin club' });
  return options;
});
const byClub = computed(() =>
  clubFilter.value === null ? videos.value : videos.value.filter((v) => (clubFilter.value === NO_CLUB ? !v.clubName : v.clubName === clubFilter.value)),
);
const statusOptions = computed<ChoiceOption<StatusFilter>[]>(() =>
  (
    [
      ['all', 'Todos'],
      ['ready', 'Listos'],
      ['working', 'En cola o comprimiendo'],
      ['failed', 'Sin comprimir'],
    ] as const
  ).map(([value, label]) => ({ value, label, count: byClub.value.filter((v) => inStatus(v.status, value)).length })),
);
const rows = computed(() => byClub.value.filter((v) => inStatus(v.status, statusFilter.value)));
const filteredBytes = computed(() => rows.value.reduce((sum, v) => sum + v.sizeBytes, 0));
const hasFilters = computed(() => clubFilter.value !== null || statusFilter.value !== 'all');
function clearFilters() {
  clubFilter.value = null;
  statusFilter.value = 'all';
}

// --- Tabla ---
type SortKey = 'uploaded' | 'club' | 'size' | 'status' | 'views';
const statusRank: Record<VideoStatus, number> = { Processing: 3, Uploaded: 2, Failed: 1, Ready: 0 };
const { sorted, sortBy, state, sortKey, sortDesc } = useSort<AdminVideoDto, SortKey>(
  rows,
  {
    uploaded: (v) => Date.parse(v.uploadedAt),
    club: (v) => `${v.clubName ?? '~'} ${v.teamName}`,
    size: (v) => v.sizeBytes,
    status: (v) => statusRank[v.status],
    views: (v) => v.views,
  },
  'uploaded',
  { ascendingFirst: ['club'] },
);
const sortOptions: SelectOption[] = [
  { value: 'uploaded', label: 'Fecha de subida' },
  { value: 'club', label: 'Club' },
  { value: 'size', label: 'Lo que ocupa' },
  { value: 'status', label: 'Estado' },
  { value: 'views', label: 'Visualizaciones' },
];

const steps = [[], ['tight'], ['stacked']] as const;
const t = {
  box: 'group/videos overflow-x-hidden data-[stacked]:overflow-x-auto',
  picker: 'hidden border-b border-slate-100 pb-2 group-data-[stacked]/videos:flex',
  table: 'min-w-full text-sm group-data-[stacked]/videos:block group-data-[tight]/videos:text-xs',
  head: 'text-xs text-slate-500 group-data-[stacked]/videos:hidden',
  th: 'px-2 py-2 text-left first:pl-0 last:pr-0 group-data-[tight]/videos:px-1',
  body: 'divide-y divide-slate-100 group-data-[stacked]/videos:block',
  row: 'align-top group-data-[stacked]/videos:block group-data-[stacked]/videos:py-3',
  td: 'px-2 py-2 first:pl-0 last:pr-0 group-data-[tight]/videos:px-1 group-data-[stacked]/videos:block group-data-[stacked]/videos:px-0 group-data-[stacked]/videos:py-0.5',
  title: 'min-w-[12rem] group-data-[tight]/videos:min-w-[9rem] group-data-[stacked]/videos:min-w-0',
  key: 'min-w-[10rem] max-w-[16rem] group-data-[stacked]/videos:max-w-none',
  label: 'hidden text-xs text-slate-500 group-data-[stacked]/videos:inline',
} as const;

const statusTone: Record<VideoStatus, Tone> = { Ready: 'green', Processing: 'blue', Uploaded: 'slate', Failed: 'amber' };
const analysisLabels: Partial<Record<VideoAnalysisState, string>> = {
  Pending: 'En cola',
  Running: 'Analizándose',
  Paused: 'En pausa',
  Ready: 'Analizado',
  Failed: 'Falló',
  Cancelled: 'Cancelado',
};
const analysisTone: Partial<Record<VideoAnalysisState, Tone>> = { Pending: 'slate', Running: 'blue', Paused: 'amber', Ready: 'green', Failed: 'red', Cancelled: 'slate' };

function sizeDetail(v: AdminVideoDto) {
  if (v.originalSizeBytes === null || v.originalSizeBytes <= v.sizeBytes) return null;
  return `Subido con ${formatBytes(v.originalSizeBytes)}`;
}

function videoDetail(v: AdminVideoDto) {
  const bits = [videoPartLabels[v.part]];
  if (v.durationSeconds) bits.push(formatMinutes(v.durationSeconds));
  if (v.height) bits.push(`${v.height}p`);
  return bits.join(' · ');
}

const working = computed(() => videos.value.filter((v) => v.status === 'Uploaded' || v.status === 'Processing').length);

// --- Reproductor ---
const playing = shallowRef<{ video: AdminVideoDto; src: string } | null>(null);
const opening = ref<string | null>(null);
async function play(v: AdminVideoDto) {
  opening.value = v.id;
  error.value = null;
  try {
    const ticket = await adminApi.videoTicket(props.token, v.id);
    playing.value = { video: v, src: api.videos.streamUrl(ticket) };
  } catch (e) {
    fail(e);
  } finally {
    opening.value = null;
  }
}

// --- Revisión del almacén ---
const check = shallowRef<VideoStorageCheckDto | null>(null);
const checking = ref(false);
const checkError = ref<string | null>(null);
const selected = ref<Set<string>>(new Set());
const deleting = ref(false);
const deletedNote = ref<string | null>(null);

async function runCheck() {
  checking.value = true;
  checkError.value = null;
  deletedNote.value = null;
  try {
    check.value = await adminApi.checkVideoStorage(props.token);
    selected.value = new Set();
  } catch (e) {
    fail(e, checkError);
  } finally {
    checking.value = false;
  }
}

const deletable = computed(() => check.value?.orphans.filter((o) => o.canDelete) ?? []);
const allSelected = computed(() => deletable.value.length > 0 && deletable.value.every((o) => selected.value.has(o.key)));
const selectedBytes = computed(() => deletable.value.filter((o) => selected.value.has(o.key)).reduce((sum, o) => sum + o.sizeBytes, 0));
function toggle(key: string) {
  const next = new Set(selected.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  selected.value = next;
}
function toggleAll() {
  selected.value = allSelected.value ? new Set() : new Set(deletable.value.map((o) => o.key));
}

async function deleteSelected() {
  const keys = [...selected.value];
  if (keys.length === 0) return;
  const ok = await confirmDialog({
    title: keys.length === 1 ? '¿Borrar el archivo sobrante?' : `¿Borrar ${keys.length} archivos sobrantes?`,
    message: `Se borran del almacén (${formatBytes(selectedBytes.value)}) y no se pueden recuperar. Antes se vuelve a comprobar cada uno: si alguno tiene vídeo ahora, se deja.`,
    confirmLabel: 'Borrar',
    danger: true,
  });
  if (!ok) return;
  deleting.value = true;
  checkError.value = null;
  try {
    const result = await adminApi.deleteOrphanVideoFiles(props.token, keys);
    await runCheck();
    deletedNote.value =
      `${result.deleted === 1 ? 'Borrado 1 archivo' : `Borrados ${result.deleted} archivos`} (${formatBytes(result.freedBytes)}).` +
      (result.skipped.length ? ` ${result.skipped.length === 1 ? 'Uno no se ha borrado' : `${result.skipped.length} no se han borrado`}: ya no estaban, ahora tienen vídeo o son de las últimas 24 horas.` : '');
  } catch (e) {
    fail(e, checkError);
  } finally {
    deleting.value = false;
  }
}
</script>

<template>
  <section class="space-y-6">
    <div class="card space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h2 class="font-semibold text-slate-900">Vídeos</h2>
          <p class="text-xs text-slate-500">
            Todos los vídeos de la web, de qué club son, quién los subió, lo que ocupan y dónde está cada archivo. Los puedes ver sin pase y
            no cuentan como visualización.
          </p>
          <p v-if="storageLabel" class="mt-2 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-600">
            <Icon :icon="storageLabel.icon" class="h-3 w-3 text-brand-500" />
            <span>Se guardan en <strong class="font-semibold text-slate-900">{{ storageLabel.title }}</strong></span>
            <span class="break-all text-slate-500">· {{ storageLabel.place }}</span>
          </p>
        </div>
        <button type="button" class="btn-ghost btn-sm" :disabled="loading" @click="load"><Icon icon="rotate-right" class="mr-1.5 h-3 w-3" />Actualizar</button>
      </div>
    </div>

    <Alert v-if="error" kind="error">{{ error }}</Alert>
    <Spinner v-if="loading && !data" />

    <template v-else-if="data">
      <div class="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Vídeos" :value="data.videos.length" :hint="working ? `${working} en cola o comprimiéndose` : 'Ninguno pendiente de comprimir'" />
        <StatCard label="Ocupan" :value="formatBytes(data.totalBytes)" :hint="data.savedBytes ? `Ahorrado al comprimir ${formatBytes(data.savedBytes)}` : undefined" accent />
        <StatCard label="Subidas a medias" :value="data.uploadsInProgress" :hint="data.uploadsInProgress ? `${formatBytes(data.uploadBytes)} recibidos` : 'Ninguna abierta'" />
        <StatCard
          label="Espacio libre"
          :value="data.availableBytes === null ? 'Sin tope' : formatBytes(data.availableBytes)"
          :hint="data.availableBytes === null ? 'R2 crece con lo que se guarda' : 'En el disco de los vídeos'"
        />
      </div>

      <section class="card space-y-4">
        <div class="grid grid-cols-1 items-end gap-3 sm:flex sm:flex-wrap">
          <div class="min-w-0 sm:min-w-64 sm:flex-1">
            <span class="label">Club</span>
            <SearchSelect id="admin-videos-club" placeholder="Todos los clubes" :model-value="clubFilter" :options="clubOptions" clearable @update:model-value="clubFilter = ($event as string | null)" />
          </div>
          <button v-if="hasFilters" type="button" class="btn-ghost btn-sm justify-self-start" @click="clearFilters">Quitar filtros</button>
        </div>
        <ChoiceToggle v-model="statusFilter" :options="statusOptions" label="Qué vídeos enseñar" size="xs" min-item="8rem" />

        <p v-if="data.videos.length === 0" class="text-sm text-slate-500">Todavía no hay ningún vídeo subido.</p>
        <p v-else-if="rows.length === 0" class="text-sm text-slate-500">Ninguno con este filtro.</p>
        <template v-else>
          <p v-if="hasFilters" class="text-xs text-slate-500">{{ rows.length }} de {{ data.videos.length }} · {{ formatBytes(filteredBytes) }}</p>
          <FitBox :steps="steps" :class="t.box">
            <SortPicker
              :class="t.picker"
              :options="sortOptions"
              :sort-key="sortKey"
              :sort-desc="sortDesc"
              :kinds="{ uploaded: 'date', club: 'text' }"
              label="Columna por la que se ordenan los vídeos"
              @sort="sortBy"
            />
            <table :class="t.table">
              <thead :class="t.head">
                <tr>
                  <SortHeader :class="t.th" label="Vídeo" title="Fecha de subida" v-bind="state('uploaded')" @sort="sortBy('uploaded')" />
                  <SortHeader :class="t.th" label="Club" title="Club y equipo" v-bind="state('club')" @sort="sortBy('club')" />
                  <SortHeader :class="t.th" class="text-right" label="Ocupa" v-bind="state('size')" @sort="sortBy('size')" />
                  <SortHeader :class="t.th" label="Estado" title="Compresión y análisis" v-bind="state('status')" @sort="sortBy('status')" />
                  <SortHeader :class="t.th" class="text-right" label="Vistas" title="Personas distintas que lo han visto" v-bind="state('views')" @sort="sortBy('views')" />
                  <th :class="t.th">Archivo</th>
                  <th :class="t.th"><span class="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody :class="t.body">
                <tr v-for="v in sorted" :key="v.id" :class="t.row">
                  <td :class="[t.td, t.title]">
                    <p class="break-words font-medium text-slate-900">{{ v.title }}</p>
                    <p class="text-xs text-slate-500">{{ videoDetail(v) }}</p>
                    <p class="text-xs text-slate-500">Subido el {{ formatKickoff(v.uploadedAt) }} por {{ v.uploadedBy }}</p>
                  </td>
                  <td :class="t.td">
                    <span :class="t.label">Club: </span>
                    <span class="text-slate-900">{{ v.clubName ?? 'Sin club' }}</span>
                    <p class="text-xs text-slate-500 group-data-[stacked]/videos:ml-1.5 group-data-[stacked]/videos:inline">{{ v.teamName }}</p>
                  </td>
                  <td :class="t.td" class="text-right group-data-[stacked]/videos:text-left">
                    <span :class="t.label">Ocupa: </span>
                    <span class="whitespace-nowrap font-semibold tabular-nums text-slate-900">{{ formatBytes(v.sizeBytes) }}</span>
                    <p v-if="sizeDetail(v)" class="whitespace-nowrap text-xs text-slate-500 group-data-[stacked]/videos:ml-1.5 group-data-[stacked]/videos:inline">{{ sizeDetail(v) }}</p>
                  </td>
                  <td :class="t.td">
                    <div class="flex flex-wrap gap-1">
                      <Badge :tone="statusTone[v.status]">{{ videoStatusLabels[v.status] }}<template v-if="v.status === 'Processing'"> · {{ v.progress }} %</template></Badge>
                      <Badge v-if="v.analysis && analysisLabels[v.analysis]" :tone="analysisTone[v.analysis] ?? 'slate'">Ojeador: {{ analysisLabels[v.analysis] }}</Badge>
                    </div>
                    <p v-if="v.processingError" class="mt-0.5 break-words text-xs text-danger">{{ v.processingError }}</p>
                  </td>
                  <td :class="t.td" class="text-right tabular-nums text-slate-700 group-data-[stacked]/videos:text-left">
                    <span :class="t.label">Vistas: </span>{{ v.views }}
                  </td>
                  <td :class="[t.td, t.key]">
                    <span :class="t.label">Archivo: </span>
                    <code class="break-all font-figures text-2xs text-slate-600">{{ v.storageKey }}</code>
                  </td>
                  <td :class="t.td" class="whitespace-nowrap text-right group-data-[stacked]/videos:pt-2 group-data-[stacked]/videos:text-left">
                    <button type="button" class="btn-secondary btn-sm" :title="`Ver ${v.title}`" v-busy="opening === v.id" :disabled="opening !== null" @click="play(v)">
                      <Icon icon="play" class="mr-1.5 h-3 w-3" />Ver
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </FitBox>
        </template>
      </section>
    </template>

    <!-- Revisión del almacén -->
    <section class="card space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h2 class="font-semibold text-slate-900">Revisión del almacén</h2>
          <p class="text-xs text-slate-500">
            Cruza lo que hay guardado con los vídeos de la web: archivos sin vídeo (de vídeos eliminados cuyo archivo no se pudo quitar,
            originales que quedaron tras comprimir o compresiones cortadas) y vídeos cuyo archivo falta. Recorre el almacén entero.
          </p>
        </div>
        <button type="button" class="btn-secondary btn-sm" v-busy="checking" :disabled="checking || deleting" @click="runCheck">
          <Icon icon="magnifying-glass" class="mr-1.5 h-3 w-3" />{{ check ? 'Revisar otra vez' : 'Revisar' }}
        </button>
      </div>

      <Alert v-if="checkError" kind="error">{{ checkError }}</Alert>
      <Alert v-if="deletedNote" kind="success">{{ deletedNote }}</Alert>

      <template v-if="check">
        <p class="text-xs text-slate-500">
          Revisado el {{ formatKickoff(check.checkedAt) }}: {{ check.files }} {{ check.files === 1 ? 'archivo' : 'archivos' }} ({{ formatBytes(check.filesBytes) }}).
        </p>

        <div v-if="check.orphans.length === 0 && check.missing.length === 0" class="flex items-center gap-2 text-sm text-success">
          <Icon icon="circle-check" class="h-4 w-4" />Todo cuadra: cada archivo tiene su vídeo y cada vídeo su archivo.
        </div>

        <div v-if="check.orphans.length" class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-semibold text-slate-900">
              Sin vídeo · {{ check.orphans.length }} ({{ formatBytes(check.orphanBytes) }})
            </h3>
            <div class="flex flex-wrap items-center gap-2">
              <label v-if="deletable.length" class="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <input type="checkbox" :checked="allSelected" @change="toggleAll" />Todos los que se pueden borrar
              </label>
              <button type="button" class="btn-ghost-danger btn-sm" v-busy="deleting" :disabled="selected.size === 0 || deleting" @click="deleteSelected">
                <Icon icon="trash" class="mr-1.5 h-3 w-3" />Borrar<template v-if="selected.size"> {{ selected.size }} ({{ formatBytes(selectedBytes) }})</template>
              </button>
            </div>
          </div>
          <ul class="divide-y divide-slate-100 text-sm">
            <li v-for="o in check.orphans" :key="o.key" class="flex items-start gap-2 py-2">
              <input
                type="checkbox"
                class="mt-1"
                :checked="selected.has(o.key)"
                :disabled="!o.canDelete"
                :aria-label="`Seleccionar ${o.key}`"
                @change="toggle(o.key)"
              />
              <div class="min-w-0 flex-1">
                <code class="break-all font-figures text-xs text-slate-700">{{ o.key }}</code>
                <p class="text-xs text-slate-500">
                  {{ formatBytes(o.sizeBytes) }} · {{ formatKickoff(o.lastModified) }}<template v-if="!o.canDelete"> · de las últimas 24 horas: puede ser una compresión o una subida que está acabando</template>
                </p>
              </div>
            </li>
          </ul>
        </div>

        <div v-if="check.missing.length" class="space-y-2">
          <h3 class="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Icon icon="triangle-exclamation" class="h-3.5 w-3.5 text-warning" />Vídeos sin archivo · {{ check.missing.length }}
          </h3>
          <p class="text-xs text-slate-500">No se pueden ver ni descargar. Si el archivo se movió a mano, vuelve a ponerlo con la misma ruta.</p>
          <ul class="divide-y divide-slate-100 text-sm">
            <li v-for="m in check.missing" :key="m.videoId" class="py-2">
              <p class="break-words text-slate-900">{{ m.title }}</p>
              <p class="text-xs text-slate-500">Subido el {{ formatDate(m.uploadedAt) }} · <code class="break-all font-figures">{{ m.storageKey }}</code></p>
            </li>
          </ul>
        </div>
      </template>
    </section>

    <Modal v-if="playing" :open="!!playing" :title="playing.video.title" size="xl" @close="playing = null">
      <VideoPlayer :key="playing.src" :src="playing.src" :type="playing.video.contentType" :title="playing.video.title" />
      <p class="mt-2 text-xs text-slate-500">{{ playing.video.clubName ?? playing.video.teamName }} · {{ videoDetail(playing.video) }} · {{ formatBytes(playing.video.sizeBytes) }}</p>
    </Modal>
  </section>
</template>
