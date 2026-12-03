<script setup lang="ts">
import { computed, defineAsyncComponent, ref, shallowRef, watch } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import VideoUploader from '@/components/videos/VideoUploader.vue';
import InfoTip from '@/components/ui/InfoTip.vue';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import Spinner from '@/components/ui/Spinner.vue';
import type { MatchVideoDto, VideoTicketDto } from '@/types/api';
import { formatBytes, formatKickoff, formatMinutes, formatViews, videoAccessLabels, videoPartLabels } from '@/utils/format';
import { confirmDialog } from '@/composables/useConfirm';
import TeamName from '@/components/teams/TeamName.vue';
import { useViewer } from '@/composables/useViewer';
import { useLivePoll } from '@/composables/useLivePoll';
import { useVideoUploadStore } from '@/stores/videoUpload';
import { formatVideoDuration } from '@/components/videos/videoChecks';

// El reproductor (Plyr y su CSS) solo se descarga cuando hay un vídeo que ver, no con cada partido.
const VideoPlayer = defineAsyncComponent(() => import('@/components/videos/VideoPlayer.vue'));
// La lista de quién lo ha visto, igual: solo se descarga la primera vez que alguien que puede verla la abre.
const VideoViewersModal = defineAsyncComponent(() => import('@/components/videos/VideoViewersModal.vue'));

const props = defineProps<{
  matchId: string;
  /** Plantilla desde la que se puede subir (solo si el usuario es de su cuerpo técnico o su club). */
  uploadSquadId?: string | null;
  canUpload?: boolean;
  /** Plantillas abiertas a solicitudes para este partido: solo en sus vídeos privados se ofrece pedir acceso. */
  requestable?: string[];
  /** El partido ya se jugó y quien mira puede llevar el acta interna: en sus vídeos se ofrece ir a analizarlos. */
  analyzable?: boolean;
  /** «Local vs Visitante» y el saque, para el panel de la subida y el nombre con el que se guarda el vídeo. */
  matchTitle?: string;
  kickoffAt?: string;
}>();

// request: un vídeo privado de una plantilla abierta a solicitudes, quien lo ve pide acceso al club (lo resuelve la
// página). share: quien lo subió quiere darle un pase a alguien de fuera (la página abre la pestaña de pases).
// analyze: quien lo subió quiere analizarlo (la página abre la sección «Del vídeo» del acta interna).
const emit = defineEmits<{ request: [squadId: string]; share: [video: MatchVideoDto]; analyze: [] }>();

const { signedIn } = useViewer();

const videos = shallowRef<MatchVideoDto[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);

let latest = 0;

// silent: sondeo mientras un vídeo se comprime; no enciende la barra de carga ni pisa lo que ya se ve si falla.
async function load(silent = false) {
  if (!silent) {
    loading.value = true;
    error.value = null;
  }
  // Solo cuenta la última petición: un sondeo que llega tarde no pisa la recarga de después de borrar o subir.
  const ticket = ++latest;
  try {
    const list = await api.matches.videos(props.matchId, silent);
    if (ticket === latest) videos.value = list;
  } catch (e) {
    if (!silent && ticket === latest) error.value = errorMessage(e);
  } finally {
    if (!silent && ticket === latest) loading.value = false;
  }
}

watch(() => props.matchId, () => void load(), { immediate: true });
defineExpose({ load });

// Mientras algún vídeo esté en cola o comprimiéndose se pregunta cada pocos segundos solo por su estado y su avance (una
// consulta en vez de la lista con sus permisos y nombres): el avance se pinta en el momento y la lista entera solo se vuelve
// a pedir cuando alguno cambia de estado (acaba, falla o se borra), que es cuando cambian su tamaño, su duración o lo que
// se puede hacer con él. Con la pestaña oculta no se pregunta; al volver, una vez enseguida.
const POLL_MS = 10_000;
const pending = (v: MatchVideoDto) => v.status === 'Uploaded' || v.status === 'Processing';
const compressing = computed(() => videos.value.some(pending));

async function checkProgress() {
  const current = videos.value;
  const watched = current.filter(pending);
  if (!watched.length) return;
  const rows = new Map((await api.matches.videosProgress(props.matchId, watched.map((v) => v.id))).map((r) => [r.id, r]));
  // Si mientras tanto se ha recargado la lista (al subir o borrar), esta respuesta ya no vale.
  if (current !== videos.value) return;
  if (watched.some((v) => rows.get(v.id)?.status !== v.status)) {
    await load(true);
    return;
  }
  if (watched.some((v) => rows.get(v.id)?.progress !== v.progress)) {
    videos.value = current.map((v) => {
      const row = rows.get(v.id);
      return row && row.progress !== v.progress ? { ...v, progress: row.progress } : v;
    });
  }
}
useLivePoll(checkProgress, POLL_MS, compressing);

// Fase de la compresión según su avance (la API lo deja en 0 mientras prueba si merece la pena y baja el original, y en 100
// mientras guarda el comprimido) y lo que le queda, calculado con el avance que se va viendo: la API no lo dice.
const firstSeen = new Map<string, { percent: number; at: number }>();
const remaining = shallowRef<Record<string, number>>({});
watch(videos, (list) => {
  const now = Date.now();
  const next: Record<string, number> = {};
  for (const v of list) {
    if (v.status !== 'Processing' || v.progress < 1 || v.progress >= 100) {
      firstSeen.delete(v.id);
      continue;
    }
    const first = firstSeen.get(v.id);
    if (!first || v.progress < first.percent) {
      firstSeen.set(v.id, { percent: v.progress, at: now });
      continue;
    }
    const advanced = v.progress - first.percent;
    if (advanced >= 2) next[v.id] = Math.round((((now - first.at) / advanced) * (100 - v.progress)) / 1000);
  }
  remaining.value = next;
}, { immediate: true });

function processingLabel(video: MatchVideoDto) {
  if (video.progress <= 0) return 'Preparando la compresión';
  if (video.progress >= 100) return 'Guardando el comprimido';
  const left = remaining.value[video.id];
  return `Comprimiendo · ${video.progress} %${left ? ` · quedan ${formatVideoDuration(left)}` : ''}`;
}

// --- Subida (por trozos, en VideoUploader) ---
const canUploadHere = computed(() => props.canUpload && !!props.uploadSquadId);
const mine = (video: MatchVideoDto) => canUploadHere.value && video.squadId === props.uploadSquadId;
const myVideos = computed(() => videos.value.filter((v) => v.squadId === props.uploadSquadId));
// La subida sigue aunque se salga de esta página (va en el almacén y se ve en el panel flotante): cuando termina una de
// este partido, la lista se recarga para que aparezca.
const videoUpload = useVideoUploadStore();
watch(() => videoUpload.lastCompleted, (video) => { if (video?.matchId === props.matchId) void load(); });

// --- Reproducción y descarga ---
const playing = ref<string | null>(null);
const streamUrl = ref<string | null>(null);
// El ticket con el que se abrió: con él se apunta la visualización (el servicio de vídeo comprueba que es de quien mira).
const streamTicket = shallowRef<VideoTicketDto | null>(null);
const busy = ref<string | null>(null);
const actionError = ref<string | null>(null);

async function play(video: MatchVideoDto) {
  busy.value = video.id;
  actionError.value = null;
  try {
    const ticket = await api.videos.ticket(video.id);
    streamTicket.value = ticket;
    streamUrl.value = api.videos.streamUrl(ticket);
    playing.value = video.id;
  } catch (e) {
    actionError.value = errorMessage(e);
  } finally {
    busy.value = null;
  }
}

function close() {
  playing.value = null;
  streamUrl.value = null;
  streamTicket.value = null;
}

function setViews(videoId: string, views: number) {
  if (videos.value.some((v) => v.id === videoId && v.views !== views)) {
    videos.value = videos.value.map((v) => (v.id === videoId ? { ...v, views } : v));
  }
}

// El reproductor avisa cuando se lleva unos segundos viéndolo: se apunta la visualización y el contador se pone al día al
// momento. Si no se puede apuntar, el vídeo se sigue viendo igual y no se dice nada.
async function watched(video: MatchVideoDto) {
  const ticket = streamTicket.value;
  if (ticket?.videoId !== video.id) return;
  try {
    setViews(video.id, (await api.videos.recordView(ticket)).views);
  } catch {
    /* el contador se queda como estaba */
  }
}

// --- Quién lo ha visto (quien lo subió y el club del equipo) ---
const viewersVideo = shallowRef<MatchVideoDto | null>(null);
const viewersOpen = ref(false);
function showViewers(video: MatchVideoDto) {
  viewersVideo.value = video;
  viewersOpen.value = true;
}

// La descarga va con su propio ticket (el de reproducción no sirve); el navegador guarda el archivo y puede reanudarlo.
async function download(video: MatchVideoDto) {
  busy.value = video.id;
  actionError.value = null;
  try {
    const ticket = await api.videos.downloadTicket(video.id);
    const link = document.createElement('a');
    link.href = api.videos.downloadUrl(ticket);
    link.download = video.fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch (e) {
    actionError.value = errorMessage(e);
  } finally {
    busy.value = null;
  }
}

async function remove(video: MatchVideoDto) {
  if (!(await confirmDialog({ title: `Eliminar «${video.title}»`, message: 'Nadie podrá verlo ni descargarlo, tampoco quien tenga un pase de este partido.', confirmLabel: 'Eliminar', danger: true }))) return;
  busy.value = video.id;
  actionError.value = null;
  try {
    await api.videos.remove(video.id);
    if (playing.value === video.id) close();
    await load();
  } catch (e) {
    actionError.value = errorMessage(e);
  } finally {
    busy.value = null;
  }
}

const accessTone = (video: MatchVideoDto) =>
  video.access === 'Owner' || video.access === 'Pass' || video.access === 'Admin' ? 'green' : video.access === 'Locked' ? 'amber' : 'slate';
const accessIcon = (video: MatchVideoDto) => (video.access === 'Locked' ? 'lock' : video.access === 'Pass' ? 'ticket' : video.access === 'Owner' ? 'users' : null);
</script>

<template>
  <section class="card">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="flex min-w-0 items-center gap-1">
        <h2 class="font-semibold text-slate-900">Vídeo del partido</h2>
        <InfoTip label="Quién sube el vídeo y quién lo ve">
          Lo sube el cuerpo técnico del equipo que grabó el partido, una vez jugado. Es privado: lo ve su plantilla y quien
          tenga un pase de este partido que le haya dado el club.
        </InfoTip>
      </div>
      <Badge v-if="videos.length > 0" tone="slate">{{ videos.length === 1 ? '1 vídeo' : `${videos.length} vídeos` }}</Badge>
    </div>

    <Alert v-if="error" kind="error" class="mt-4">{{ error }}</Alert>
    <Alert v-if="actionError" kind="error" class="mt-4">{{ actionError }}</Alert>

    <Spinner v-if="loading && videos.length === 0" class="mt-4" />

    <template v-else>
      <div v-if="videos.length === 0" class="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-line bg-surface-2 px-4 py-5 text-sm text-slate-500">
        <Icon icon="video" class="h-5 w-5 shrink-0 text-slate-400" />
        <p>
          No hay ningún vídeo de este partido que puedas ver.
          <template v-if="canUploadHere"> Súbelo desde aquí abajo, entero o en dos partes.</template>
        </p>
      </div>

      <ul v-else class="mt-4 space-y-4">
        <li v-for="video in videos" :key="video.id" class="overflow-hidden rounded-xl border border-line bg-surface-2">
          <div class="flex flex-col gap-4 p-4 lg:flex-row lg:items-start lg:justify-between">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <Badge tone="blue">{{ videoPartLabels[video.part] }}</Badge>
                <Badge :tone="accessTone(video)">
                  <Icon v-if="accessIcon(video)" :icon="accessIcon(video)!" class="mr-1 h-3 w-3" />{{ videoAccessLabels[video.access] }}
                </Badge>
                <Badge v-if="video.status === 'Processing'" tone="blue">
                  <Icon icon="rotate-right" class="mr-1 h-3 w-3 animate-spin" />{{ processingLabel(video) }}
                </Badge>
                <Badge v-else-if="video.status === 'Uploaded'" tone="slate">
                  <Icon icon="clock" class="mr-1 h-3 w-3" />En cola para comprimir
                </Badge>
                <Badge v-else-if="video.status === 'Failed' && mine(video)" tone="amber">
                  <Icon icon="triangle-exclamation" class="mr-1 h-3 w-3" />Sin comprimir
                </Badge>
                <Badge v-else-if="video.height" tone="slate">{{ video.height }}p</Badge>
              </div>
              <p class="mt-2 break-words font-semibold text-slate-900">{{ video.title }}</p>
              <p class="mt-1 text-xs text-slate-500">
                <TeamName :name="video.teamName" :team-id="video.teamId" />
                <span class="mx-1.5 text-slate-300">·</span>subido por {{ video.uploadedBy }}
                <span class="mx-1.5 text-slate-300">·</span>{{ formatKickoff(video.uploadedAt) }}
                <!-- Lo que ocupa solo le importa a quien lo subió: a los demás la API no se lo manda. -->
                <template v-if="video.sizeBytes != null"><span class="mx-1.5 text-slate-300">·</span>{{ formatBytes(video.sizeBytes) }}<template v-if="video.originalSizeBytes"> (antes {{ formatBytes(video.originalSizeBytes) }})</template></template>
                <template v-if="video.durationSeconds"><span class="mx-1.5 text-slate-300">·</span>{{ formatMinutes(video.durationSeconds) }}</template>
                <!-- Cuántas personas distintas lo han visto: para todos los que pueden verlo (quién, solo quien lo subió y el club). -->
                <template v-if="video.views != null"><span class="mx-1.5 text-slate-300">·</span><span class="whitespace-nowrap"><Icon icon="eye" class="mr-1 h-3 w-3 text-slate-400" />{{ formatViews(video.views) }}</span></template>
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end">
              <button v-if="video.canWatch && playing !== video.id" type="button" class="btn-primary btn-sm py-1.5" v-busy="busy === video.id" :disabled="busy === video.id" @click="play(video)">
                <Icon icon="play" class="mr-1.5 h-3 w-3" />Ver
              </button>
              <template v-else-if="video.canWatch">
                <button type="button" class="btn-secondary btn-sm py-1.5" title="Pide un enlace nuevo si el vídeo dejó de cargar" v-busy="busy === video.id" :disabled="busy === video.id" @click="play(video)">
                  <Icon icon="rotate-right" class="mr-1.5 h-3 w-3" />Recargar
                </button>
                <button type="button" class="btn-secondary btn-sm py-1.5" @click="close">
                  <Icon icon="xmark" class="mr-1.5 h-3 w-3" />Cerrar
                </button>
              </template>
              <button v-if="video.canDownload" type="button" class="btn-secondary btn-sm py-1.5" title="Descargar el archivo" :disabled="busy === video.id" @click="download(video)">
                <Icon icon="download" class="mr-1.5 h-3 w-3" />Descargar
              </button>
              <button v-if="video.canSeeViewers" type="button" class="btn-secondary btn-sm py-1.5" title="Quién lo ha visto, cuándo y cuántas veces" @click="showViewers(video)">
                <Icon icon="eye" class="mr-1.5 h-3 w-3" />Quién lo ha visto
              </button>
              <template v-if="video.access === 'Locked' && requestable?.includes(video.squadId)">
                <button v-if="signedIn" type="button" class="btn-secondary btn-sm py-1.5" @click="emit('request', video.squadId)">
                  <Icon icon="ticket" class="mr-1.5 h-3 w-3" />Solicitar acceso
                </button>
                <span v-else class="text-xs text-slate-500">
                  <RouterLink to="/login" class="text-accent-400 hover:underline">Entra</RouterLink> para pedir acceso
                </span>
              </template>
              <span v-if="video.canDelete" class="lg:ml-1 lg:border-l lg:border-line lg:pl-3">
                <button type="button" class="btn-ghost-danger btn-sm py-1.5" v-busy="busy === video.id" :disabled="busy === video.id" @click="remove(video)">
                  <Icon icon="trash" class="mr-1.5 h-3 w-3" />Eliminar
                </button>
              </span>
            </div>
          </div>

          <div v-if="mine(video)" class="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs text-slate-600">
            <p v-if="video.status === 'Failed'" class="min-w-0 flex-1">
              <Icon icon="triangle-exclamation" class="mr-1.5 h-3 w-3 text-warning" />No se pudo comprimir<template v-if="video.processingError">: {{ video.processingError }}</template>. Se sirve tal cual se subió.
            </p>
            <div class="ml-auto flex flex-wrap items-center justify-end gap-2">
              <!-- La ayuda de cada vídeo, solo si se pide: lo que hace el servidor, quién lo ve y qué saca el analizador. -->
              <InfoTip label="Sobre este vídeo">
                <ul class="space-y-2">
                  <li v-if="video.status === 'Uploaded' || video.status === 'Processing'" class="flex gap-2">
                    <Icon icon="rotate-right" class="mt-0.5 h-3 w-3 shrink-0 text-accent-400" />
                    <span>El servidor prueba antes con unos trozos si comprimirlo (sin bajar de 1080p) lo aligera de verdad: si ya viene comprimido, se queda tal cual; si no, lo comprime, y un partido entero puede tardar un par de horas. Mientras tanto se ve y se descarga tal cual se subió.</span>
                  </li>
                  <li class="flex gap-2">
                    <Icon icon="lock" class="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                    <span>Solo lo ve tu plantilla. Para que alguien de fuera lo vea o lo descargue, dale un pase de este partido.</span>
                  </li>
                  <li v-if="analyzable" class="flex gap-2">
                    <Icon icon="magnifying-glass" class="mt-0.5 h-3 w-3 shrink-0 text-accent-400" />
                    <span>El analizador saca del vídeo una propuesta para el acta interna (tiros, posesión, quién jugó); tarda unos dos tercios de lo que dura el vídeo.</span>
                  </li>
                </ul>
              </InfoTip>
              <button v-if="analyzable" type="button" class="btn-secondary btn-sm py-1.5" :disabled="video.status === 'Uploaded' || video.status === 'Processing'" :title="video.status === 'Uploaded' || video.status === 'Processing' ? 'Cuando termine de comprimirse' : 'Ir a la sección «Del vídeo» del acta interna'" @click="emit('analyze')">
                <Icon icon="magnifying-glass" class="mr-1.5 h-3 w-3" />Analizar el vídeo
              </button>
              <button type="button" class="btn-secondary btn-sm py-1.5" @click="emit('share', video)">
                <Icon icon="ticket" class="mr-1.5 h-3 w-3" />Generar un pase
              </button>
            </div>
          </div>

          <div v-if="playing === video.id && streamUrl" class="border-t border-line p-3">
            <VideoPlayer :key="streamUrl" :src="streamUrl" :type="video.contentType" :title="video.title" @watched="watched(video)" />
          </div>
        </li>
      </ul>

      <VideoUploader
        v-if="canUploadHere && uploadSquadId"
        class="mt-5"
        :squad-id="uploadSquadId"
        :match-id="matchId"
        :existing="myVideos"
        :match-title="matchTitle"
        :kickoff-at="kickoffAt"
      />
    </template>

    <VideoViewersModal
      v-if="viewersVideo"
      :open="viewersOpen"
      :video="viewersVideo"
      @counted="(views) => viewersVideo && setViews(viewersVideo.id, views)"
      @close="viewersOpen = false"
    />
  </section>
</template>
