import { computed, ref, shallowRef, watch } from 'vue';
import { defineStore } from 'pinia';
import { useEventListener } from '@vueuse/core';
import { api } from '@/api';
import { ApiError, errorMessage } from '@/api/http';
import { uploadVideoChunk } from '@/api/videoUpload';
import { useAuthStore } from '@/stores/auth';
import type { MatchVideoDto, VideoPart, VideoUploadDto } from '@/types/api';

// La subida de un vídeo de partido vive aquí y no en la página desde la que se elige: se sigue enviando por trozos
// mientras se navega por la app y se ve en el panel flotante (UploadDock) hasta que termina o se cancela. Solo hay una a
// la vez. Si se cierra o se recarga la pestaña se para, pero la API guarda los trozos recibidos 24 horas desde el último:
// eligiendo el mismo archivo (mismo nombre y tamaño) en el mismo partido, continúa donde se quedó.

export type UploadStatus = 'idle' | 'uploading' | 'paused' | 'finishing' | 'done' | 'failed';

export interface UploadJob {
  squadId: string;
  matchId: string;
  /** «CD Vallobín vs Real Titánico», para reconocerla en el panel. */
  matchTitle: string;
  part: VideoPart;
  file: File;
  contentType: string;
}

interface Remembered { uploadId: string; fileName: string; sizeBytes: number; part: VideoPart }

const MAX_RETRIES = 4;
const storageKey = (squadId: string, matchId: string) => `tt.video-upload.${squadId}.${matchId}`;

export function rememberedUpload(squadId: string, matchId: string): Remembered | null {
  try { return JSON.parse(localStorage.getItem(storageKey(squadId, matchId)) ?? 'null'); } catch { return null; }
}

export function forgetUpload(squadId: string, matchId: string) {
  try { localStorage.removeItem(storageKey(squadId, matchId)); } catch { /* sin almacenamiento local */ }
}

function rememberUpload(s: VideoUploadDto) {
  try {
    const value: Remembered = { uploadId: s.uploadId, fileName: s.fileName, sizeBytes: s.sizeBytes, part: s.part };
    localStorage.setItem(storageKey(s.squadId, s.matchId), JSON.stringify(value));
  } catch { /* sin almacenamiento local */ }
}

/** La subida a medias de ese partido es de este mismo archivo: al subirlo se continúa, y ya tiene su sitio reservado. */
export const isResumable = (squadId: string, matchId: string, file: File) => {
  const saved = rememberedUpload(squadId, matchId);
  return !!saved && saved.fileName === file.name && saved.sizeBytes === file.size;
};

export const useVideoUploadStore = defineStore('videoUpload', () => {
  const auth = useAuthStore();

  const job = shallowRef<UploadJob | null>(null);
  const status = ref<UploadStatus>('idle');
  const session = shallowRef<VideoUploadDto | null>(null);
  const sentBytes = ref(0);
  const speed = ref(0);
  const error = ref<string | null>(null);
  const result = shallowRef<MatchVideoDto | null>(null);
  /** El último vídeo que terminó de subirse: la lista de vídeos de su partido se recarga al verlo cambiar. */
  const lastCompleted = shallowRef<MatchVideoDto | null>(null);
  const minimized = ref(false);

  let controller: AbortController | null = null;
  let operation = 0;

  /** Hay una subida empezada que todavía no ha terminado ni se ha cancelado. */
  const active = computed(() => status.value === 'uploading' || status.value === 'paused' || status.value === 'finishing');
  const percent = computed(() => (job.value ? Math.min(100, Math.floor((sentBytes.value / job.value.file.size) * 100)) : 0));
  const remainingSeconds = computed(() =>
    job.value && speed.value > 0 && status.value === 'uploading' ? Math.round((job.value.file.size - sentBytes.value) / speed.value) : null,
  );

  const isFor = (squadId: string, matchId: string) => !!job.value && job.value.squadId === squadId && job.value.matchId === matchId;

  async function start(next: UploadJob) {
    if (active.value && job.value && !(isFor(next.squadId, next.matchId) && job.value.file === next.file)) {
      throw new Error(`Ya se está subiendo el vídeo de ${job.value.matchTitle}: espera a que termine o cancélalo.`);
    }
    job.value = next;
    result.value = null;
    minimized.value = false;
    await run();
  }

  // Si hay una subida a medias del mismo archivo (mismo nombre y tamaño), se continúa donde se quedó.
  async function resumableSession(j: UploadJob): Promise<VideoUploadDto | null> {
    const saved = rememberedUpload(j.squadId, j.matchId);
    if (!saved || saved.fileName !== j.file.name || saved.sizeBytes !== j.file.size) return null;
    try {
      return await api.videos.uploadSession(j.squadId, saved.uploadId);
    } catch {
      forgetUpload(j.squadId, j.matchId);
      return null;
    }
  }

  async function run() {
    const j = job.value;
    if (!j || status.value === 'uploading' || status.value === 'finishing') return;
    const current = ++operation;
    error.value = null;
    status.value = 'uploading';
    try {
      // Al reanudar se pregunta por dónde va: con la pausa pudo llegar algún trozo más de lo que se vio.
      let s: VideoUploadDto | null = null;
      if (session.value) {
        try {
          s = await api.videos.uploadSession(j.squadId, session.value.uploadId);
        } catch {
          session.value = null;
          forgetUpload(j.squadId, j.matchId);
        }
      }
      s ??= await resumableSession(j);
      if (!s) {
        s = await api.videos.beginUpload(j.squadId, j.matchId, { part: j.part, fileName: j.file.name, contentType: j.contentType, sizeBytes: j.file.size });
        rememberUpload(s);
      } else if (s.part !== j.part) {
        job.value = { ...j, part: s.part };
      }
      if (current !== operation) return;
      session.value = s;
      sentBytes.value = s.receivedBytes;
      await sendChunks(j.file, s, current);
    } catch (e) {
      if (current !== operation || (e as DOMException)?.name === 'AbortError') return;
      error.value = errorMessage(e);
      status.value = session.value ? 'paused' : 'failed';
    }
  }

  async function sendChunks(file: File, s: VideoUploadDto, current: number) {
    const uploadController = new AbortController();
    controller = uploadController;
    let index = s.nextChunk;
    let lastTick = performance.now();
    let lastBytes = sentBytes.value;

    while (sentBytes.value < file.size) {
      const startByte = index * s.chunkSize;
      const chunk = file.slice(startByte, Math.min(startByte + s.chunkSize, file.size));
      let attempt = 0;
      for (;;) {
        try {
          uploadController.signal.throwIfAborted();
          const answer = await uploadVideoChunk(s.squadId, s.uploadId, index, chunk, (loaded) => {
            sentBytes.value = startByte + loaded;
            const now = performance.now();
            if (now - lastTick > 800) {
              const instant = ((sentBytes.value - lastBytes) * 1000) / (now - lastTick);
              speed.value = speed.value > 0 ? speed.value * 0.7 + instant * 0.3 : instant;
              lastTick = now;
              lastBytes = sentBytes.value;
            }
          }, uploadController.signal);
          sentBytes.value = answer.receivedBytes;
          index = answer.nextChunk;
          break;
        } catch (e) {
          if ((e as DOMException)?.name === 'AbortError') throw e;
          // Un trozo fuera de orden significa que la API ya lo tenía (respuesta perdida): se pregunta por dónde va.
          if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) {
            const now = await api.videos.uploadSession(s.squadId, s.uploadId);
            if (now.nextChunk !== index) { sentBytes.value = now.receivedBytes; index = now.nextChunk; break; }
            throw e;
          }
          if (++attempt > MAX_RETRIES) throw e;
          await new Promise((r) => setTimeout(r, 1000 * 2 ** (attempt - 1)));
        }
      }
    }

    uploadController.signal.throwIfAborted();
    status.value = 'finishing';
    const video = await api.videos.completeUpload(s.squadId, s.uploadId);
    if (current !== operation) return;
    forgetUpload(s.squadId, s.matchId);
    session.value = null;
    controller = null;
    speed.value = 0;
    result.value = video;
    lastCompleted.value = video;
    status.value = 'done';
    minimized.value = false;
  }

  function pause() {
    if (status.value !== 'uploading') return;
    operation += 1;
    controller?.abort();
    status.value = 'paused';
    speed.value = 0;
  }

  async function cancel() {
    const j = job.value;
    const s = session.value;
    operation += 1;
    controller?.abort();
    if (s) {
      try { await api.videos.cancelUpload(s.squadId, s.uploadId); } catch { /* ya no existía */ }
    }
    if (j) forgetUpload(j.squadId, j.matchId);
    clear();
  }

  function clear() {
    job.value = null;
    session.value = null;
    controller = null;
    sentBytes.value = 0;
    speed.value = 0;
    error.value = null;
    result.value = null;
    status.value = 'idle';
    minimized.value = false;
  }

  /** Cierra el panel de una subida terminada o que no llegó a empezar. */
  function dismiss() {
    if (!active.value) clear();
  }

  // Al cerrar la sesión la subida se para y el panel desaparece (la siguiente cuenta en este equipo no la ve). Lo
  // recibido se queda en la API: la misma cuenta la continúa eligiendo el mismo archivo.
  watch(() => auth.isAuthenticated, (signedIn) => {
    if (signedIn || !job.value) return;
    operation += 1;
    controller?.abort();
    clear();
  });

  // Cerrar o recargar la pestaña corta la subida: el navegador pregunta antes.
  useEventListener(window, 'beforeunload', (event: BeforeUnloadEvent) => {
    if (status.value === 'uploading' || status.value === 'finishing') {
      event.preventDefault();
      event.returnValue = '';
    }
  });

  return { job, status, session, sentBytes, speed, error, result, lastCompleted, minimized, active, percent, remainingSeconds, isFor, start, pause, resume: run, cancel, dismiss };
});
