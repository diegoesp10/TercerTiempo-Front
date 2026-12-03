<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { useDropZone } from '@vueuse/core';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import SearchSelect, { type SelectOption } from '@/components/ui/SearchSelect.vue';
import InfoTip from '@/components/ui/InfoTip.vue';
import { storageLevel } from '@/components/licensing/plans';
import VideoFileCheck from '@/components/videos/VideoFileCheck.vue';
import { contentTypeFor, verdictOf, videoChecks } from '@/components/videos/videoChecks';
import { confirmDialog } from '@/composables/useConfirm';
import { forgetUpload, isResumable, rememberedUpload, useVideoUploadStore } from '@/stores/videoUpload';
import type { ClubStorageDto, MatchVideoDto, VideoPart, VideoUploadDto } from '@/types/api';
import { formatStorage, videoPartLabels } from '@/utils/format';
import { readVideoFileInfo, type VideoFileInfo } from '@/utils/videoFileInfo';

// Elegir el vídeo de un partido y mandarlo a subir. Al elegir el archivo se lee en el navegador (sin mandarlo) y se dice si
// es apto: cada requisito con lo que tiene el archivo y lo que ocupa frente al espacio del club (VideoFileCheck). La subida
// no vive aquí sino en el almacén videoUpload: sigue en el panel flotante (UploadDock) aunque se cambie de página.
const props = defineProps<{
  squadId: string;
  matchId: string;
  existing: MatchVideoDto[];
  /** «Local vs Visitante», para el panel de la subida y el nombre con el que se guarda. */
  matchTitle?: string;
  kickoffAt?: string;
}>();

const upload = useVideoUploadStore();

const parts: VideoPart[] = ['Full', 'FirstHalf', 'SecondHalf'];
const taken = computed(() => new Set(props.existing.map((v) => v.part)));
const partOptions = computed<SelectOption[]>(() =>
  parts.map((part) => ({
    value: part,
    label: videoPartLabels[part],
    hint: taken.value.has(part) ? 'ya subido' : taken.value.size > 0 && (part === 'Full' || taken.value.has('Full')) ? 'no se mezcla con lo subido' : undefined,
    disabled: taken.value.has(part) || (taken.value.size > 0 && (part === 'Full' || taken.value.has('Full'))),
  })),
);
// Ya está todo lo que admite el partido (el completo o las dos partes): no se puede subir otro sin borrar antes.
const allTaken = computed(() => partOptions.value.every((o) => o.disabled));
const defaultPart = (): VideoPart | null => (partOptions.value.find((o) => !o.disabled)?.value as VideoPart | undefined) ?? null;
const part = ref<VideoPart | null>(defaultPart());
watch(taken, () => { if (!part.value || partOptions.value.find((o) => o.value === part.value)?.disabled) part.value = defaultPart(); });

// Espacio de vídeo que le queda al club (lo comparten todos sus equipos). La API lo vuelve a comprobar al abrir la subida.
const space = ref<ClubStorageDto | null>(null);
async function loadSpace() {
  try { space.value = await api.videos.squadSpace(props.squadId); } catch { space.value = null; }
}
// Ámbar desde el 80 % (cuando se avisa al club) o con menos de lo que suele ocupar un partido.
const spaceTone = computed(() =>
  !space.value ? '' : space.value.full ? 'text-danger' : storageLevel(space.value) > 0 || space.value.freeBytes < 6e9 ? 'text-warning' : 'text-slate-500',
);

// Subida a medias de este partido (se cerró la pestaña o se cortó): se continúa eligiendo el mismo archivo.
const pending = shallowRef<VideoUploadDto | null>(null);
async function loadPending() {
  const saved = rememberedUpload(props.squadId, props.matchId);
  if (!saved || (upload.active && upload.isFor(props.squadId, props.matchId))) {
    pending.value = null;
    return;
  }
  try {
    pending.value = await api.videos.uploadSession(props.squadId, saved.uploadId);
  } catch {
    forgetUpload(props.squadId, props.matchId);
    pending.value = null;
  }
}

async function discardPending() {
  const p = pending.value;
  if (!p) return;
  const ok = await confirmDialog({
    title: 'Descartar la subida a medias',
    message: `Se borra lo que ya había llegado de «${p.fileName}» (${formatStorage(p.receivedBytes)} de ${formatStorage(p.sizeBytes)}) y se libera su sitio en el espacio del club.`,
    confirmLabel: 'Descartarla',
    cancelLabel: 'Mantenerla',
    danger: true,
  });
  if (!ok) return;
  try { await api.videos.cancelUpload(props.squadId, p.uploadId); } catch { /* ya había caducado */ }
  forgetUpload(props.squadId, props.matchId);
  pending.value = null;
  void loadSpace();
}

onMounted(() => { void loadSpace(); void loadPending(); });
// Al terminar, cancelarse o fallar una subida cambian el espacio libre y lo que queda a medias.
watch(() => upload.status, (status) => {
  if (status === 'done' || status === 'idle' || status === 'failed' || status === 'paused') {
    void loadSpace();
    void loadPending();
  }
});

const busyHere = computed(() => upload.active && upload.isFor(props.squadId, props.matchId));
const busyElsewhere = computed(() => upload.active && !upload.isFor(props.squadId, props.matchId));
const busyText = computed(() => (upload.status === 'paused' ? 'Subida en pausa' : upload.status === 'finishing' ? 'Guardando el vídeo' : 'Subiendo el vídeo'));

// --- Archivo elegido y su comprobación ---
const file = shallowRef<File | null>(null);
const info = shallowRef<VideoFileInfo | null>(null);
const reading = ref(false);
const startError = ref<string | null>(null);
let readToken = 0;

const resuming = computed(() => !!file.value && !!pending.value && isResumable(props.squadId, props.matchId, file.value));
// Al reanudar se sube como lo que se eligió entonces, aunque ahora diga otra cosa «Qué subes».
const chosenPart = computed<VideoPart | null>(() => (resuming.value && pending.value ? pending.value.part : part.value));
// Si se sube otro archivo, la subida a medias se descarta antes: su sitio reservado cuenta como libre.
const released = computed(() => (pending.value && file.value && !resuming.value ? pending.value.sizeBytes : 0));
const spaceForCheck = computed<ClubStorageDto | null>(() =>
  space.value && released.value ? { ...space.value, freeBytes: space.value.freeBytes + released.value } : space.value,
);

const checks = computed(() =>
  file.value && info.value
    ? videoChecks({ file: file.value, info: info.value, part: chosenPart.value, space: spaceForCheck.value, resuming: resuming.value })
    : [],
);
const verdict = computed(() => (info.value ? verdictOf(checks.value) : null));
const canUpload = computed(() => !!file.value && !!info.value && !reading.value && !!chosenPart.value && verdict.value !== 'fail' && !!contentTypeFor(info.value));

const madridDate = new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Madrid' });
// El mismo nombre que le pone la API (MatchVideoNames): el del archivo no se guarda.
const savedName = computed(() => {
  if (!props.matchTitle || !props.kickoffAt || !chosenPart.value) return null;
  const date = madridDate.format(new Date(props.kickoffAt)).replace(/\//g, '-');
  const tail = chosenPart.value === 'FirstHalf' ? ' (1ª parte)' : chosenPart.value === 'SecondHalf' ? ' (2ª parte)' : '';
  return `${props.matchTitle} ${date}${tail}`;
});

const dropRef = ref<HTMLElement | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const { isOverDropZone } = useDropZone(dropRef, { onDrop: (files) => void pick(files?.[0] ?? null), multiple: false, preventDefaultForUnhandled: true });

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  void pick(input.files?.[0] ?? null);
  input.value = '';
}

async function pick(picked: File | null) {
  if (!picked || busyElsewhere.value || busyHere.value) return;
  const token = ++readToken;
  file.value = picked;
  info.value = null;
  startError.value = null;
  reading.value = true;
  void loadSpace();
  try {
    const result = await readVideoFileInfo(picked);
    if (token === readToken) info.value = result;
  } catch {
    if (token === readToken) {
      info.value = { container: 'other', codec: null, codecTag: null, width: null, height: null, frameRate: null, durationSeconds: null, playable: false };
    }
  } finally {
    if (token === readToken) reading.value = false;
  }
}

function clearFile() {
  readToken += 1;
  file.value = null;
  info.value = null;
  reading.value = false;
}

const starting = ref(false);
async function submit() {
  const f = file.value;
  const contentType = contentTypeFor(info.value);
  const chosen = chosenPart.value;
  if (!canUpload.value || !f || !contentType || !chosen) return;
  startError.value = null;
  starting.value = true;
  try {
    if (pending.value && !resuming.value) {
      try { await api.videos.cancelUpload(props.squadId, pending.value.uploadId); } catch { /* ya había caducado */ }
      forgetUpload(props.squadId, props.matchId);
      pending.value = null;
    }
  } finally {
    starting.value = false;
  }
  // No se espera: la subida sigue en el almacén y se ve en el panel flotante; aquí solo falla si ya hay otra en marcha.
  upload.start({ squadId: props.squadId, matchId: props.matchId, matchTitle: props.matchTitle ?? 'este partido', part: chosen, file: f, contentType })
    .catch((e) => { startError.value = errorMessage(e); });
  clearFile();
}
</script>

<template>
  <div class="border-t border-slate-100 pt-4">
    <Alert v-if="busyElsewhere && upload.job" kind="info">
      Ya se está subiendo el vídeo de <strong>{{ upload.job.matchTitle }}</strong> ({{ upload.percent }} %). Se sube un vídeo cada vez: cuando
      termine o la canceles desde el panel de abajo, podrás subir este.
    </Alert>

    <div v-else-if="busyHere" class="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm">
      <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface text-brand-500">
        <Icon :icon="upload.status === 'paused' ? 'pause' : 'cloud-arrow-up'" class="h-4 w-4" />
      </span>
      <div class="min-w-0 flex-1">
        <p class="font-medium text-slate-900">
          {{ busyText }}<template v-if="upload.job"> · {{ videoPartLabels[upload.job.part].toLowerCase() }}</template>
          <span class="font-figures tabular-nums text-slate-500"> · {{ upload.percent }} %</span>
        </p>
        <p class="text-xs text-slate-500">Va en el panel de abajo: puedes moverte por Tercer Tiempo mientras sube, sin cerrar esta pestaña.</p>
      </div>
      <button type="button" class="btn-secondary btn-sm" @click="upload.minimized = false">Ver el avance</button>
    </div>

    <template v-else>
      <div v-if="pending && !file" class="mb-4 flex flex-wrap items-start gap-3 rounded-xl border border-info-line bg-info-soft px-4 py-3 text-sm text-info-strong">
        <Icon icon="pause" class="mt-0.5 h-4 w-4 shrink-0" />
        <div class="min-w-0 flex-1">
          <p class="font-semibold">
            Tienes una subida a medias: {{ videoPartLabels[pending.part].toLowerCase() }}, {{ formatStorage(pending.receivedBytes) }} de {{ formatStorage(pending.sizeBytes) }}
          </p>
          <p class="mt-0.5 break-words text-xs">Elige el mismo archivo (<span class="break-all">«{{ pending.fileName }}»</span>) y sigue donde se quedó. Se guarda 24 horas desde el último trozo que llegó.</p>
        </div>
        <button type="button" class="btn-ghost btn-sm" @click="discardPending">Descartarla</button>
      </div>

      <div v-if="allTaken && !pending" class="flex items-start gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm text-slate-600">
        <Icon icon="circle-info" class="mt-0.5 h-4 w-4 shrink-0 text-accent-400" />
        <p class="min-w-0 flex-1">
          <template v-if="taken.has('Full')">Ya está subido el partido completo. Para subir otro vídeo de este partido, elimina antes el que hay.</template>
          <template v-else>Ya están subidas las dos partes. Para cambiar una, elimínala antes y sube la nueva.</template>
        </p>
      </div>

      <div v-else class="space-y-4">
        <div class="w-48">
          <label class="label" for="video-part">Qué subes</label>
          <SearchSelect
            id="video-part"
            placeholder="Elige"
            :model-value="chosenPart"
            :options="partOptions"
            :disabled="resuming"
            @update:model-value="part = ($event as VideoPart | null)"
          />
        </div>

        <div>
          <div class="mb-1 flex items-center gap-1">
            <span class="label mb-0">Archivo de vídeo</span>
            <InfoTip class="-my-1" label="Qué vídeo se puede subir y cómo va la subida">
              <ul class="space-y-2">
                <li class="flex gap-2">
                  <Icon icon="circle-check" class="mt-0.5 h-3 w-3 shrink-0 text-success" />
                  <span>Al elegirlo te decimos si es apto antes de subir nada: MP4 (H.264) o WebM, hasta 20 GB y que quepa en el espacio de vídeo del club. Mejor en 1080p y en horizontal.</span>
                </li>
                <li class="flex gap-2">
                  <Icon icon="cloud-arrow-up" class="mt-0.5 h-3 w-3 shrink-0 text-accent-400" />
                  <span>La subida sigue en un panel abajo mientras usas Tercer Tiempo: no hace falta quedarse en esta página, solo no cerrar la pestaña. Si se corta, eligiendo el mismo archivo sigue donde se quedó (durante 24 horas).</span>
                </li>
              </ul>
            </InfoTip>
          </div>
          <div
            ref="dropRef"
            class="flex cursor-pointer items-center rounded-xl border-2 border-dashed transition"
            :class="[
              file ? 'flex-row gap-3 px-4 py-3 text-left' : 'flex-col justify-center gap-1 px-4 py-7 text-center',
              isOverDropZone ? 'border-brand-400 bg-brand-500/10' : 'border-line bg-surface-2 hover:border-brand-400',
            ]"
            role="button"
            tabindex="0"
            :aria-label="file ? 'Cambiar el archivo de vídeo' : 'Elegir o arrastrar el archivo de vídeo'"
            @click="fileInput?.click()"
            @keydown.enter.prevent="fileInput?.click()"
            @keydown.space.prevent="fileInput?.click()"
          >
            <input id="video-file" ref="fileInput" type="file" accept="video/*,.mp4,.m4v,.webm,.mov,.mkv" class="hidden" @change="onFileChange" />
            <Icon icon="cloud-arrow-up" class="shrink-0" :class="[file ? 'h-5 w-5' : 'h-7 w-7', isOverDropZone ? 'text-brand-500' : 'text-slate-400']" />
            <template v-if="file">
              <p class="min-w-0 flex-1 text-sm text-slate-600">
                {{ isOverDropZone ? 'Suéltalo aquí para cambiarlo' : 'Haz clic o arrastra otro archivo para cambiarlo' }}
              </p>
            </template>
            <template v-else>
              <p class="text-sm font-medium text-slate-800">{{ isOverDropZone ? 'Suéltalo aquí' : 'Arrastra el vídeo aquí o haz clic para elegirlo' }}</p>
              <p v-if="space" class="text-xs" :class="spaceTone">
                {{ space.full ? 'El club no tiene espacio libre para vídeos' : `Al club le quedan ${formatStorage(space.freeBytes)} libres` }}
              </p>
            </template>
          </div>
        </div>

        <VideoFileCheck v-if="file" :file="file" :info="info" :checks="checks" :space="space" :resuming="resuming" :released="released">
          <div v-if="info" class="space-y-3 border-t border-line pt-4">
            <p v-if="savedName && verdict !== 'fail'" class="text-xs text-slate-500">Se guarda como <strong class="break-words text-slate-800">{{ savedName }}</strong>, lo llames como lo llames.</p>
            <p v-if="resuming && pending" class="text-xs text-info-strong">
              <Icon icon="rotate-right" class="mr-1 h-3 w-3" />Es la subida que se quedó a medias: sigue desde {{ formatStorage(pending.receivedBytes) }}.
            </p>
            <p v-else-if="pending" class="text-xs text-warning-strong">
              <Icon icon="triangle-exclamation" class="mr-1 h-3 w-3" />Al subir este se descarta la subida a medias de «{{ pending.fileName }}».
            </p>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" class="btn-primary" :disabled="!canUpload || starting" @click="submit">
                <Icon :icon="resuming ? 'rotate-right' : 'arrow-up-from-bracket'" class="mr-1.5 h-3.5 w-3.5" />{{ resuming ? 'Seguir subiendo' : 'Subir vídeo' }}
              </button>
              <button type="button" class="btn-ghost" @click="clearFile">Elegir otro</button>
            </div>
            <p v-if="!chosenPart" class="text-xs font-medium text-warning-strong">Elige arriba «Qué subes» para poder subirlo.</p>
          </div>
        </VideoFileCheck>

        <Alert v-if="startError" kind="error">{{ startError }}</Alert>
      </div>
    </template>
  </div>
</template>
