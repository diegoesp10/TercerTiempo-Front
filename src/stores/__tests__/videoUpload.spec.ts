import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { ApiError } from '@/api/http';
import { uploadVideoChunk } from '@/api/videoUpload';
import { useAuthStore } from '@/stores/auth';
import { forgetUpload, isResumable, rememberedUpload, useVideoUploadStore, type UploadJob } from '@/stores/videoUpload';
import { matchVideo, storeSession, uploadSession } from '@/test/factories';
import type { VideoUploadDto } from '@/types/api';

// El envío de cada trozo va por XMLHttpRequest (tiene su propio test): aquí se simula la API que los recibe.
vi.mock('@/api/videoUpload', () => ({ uploadVideoChunk: vi.fn() }));
const sendChunk = vi.mocked(uploadVideoChunk);

const SQUAD = 'squad-1';
const MATCH = 'match-1';

const videoFile = (content = '0123456789', name = 'partido.mp4') => new File([content], name, { type: 'video/mp4' });

function job(file = videoFile()): UploadJob {
  return { squadId: SQUAD, matchId: MATCH, matchTitle: 'CD Vallobín vs Real Titánico', part: 'Full', file, contentType: 'video/mp4' };
}

/** Lo que la API sabe de la subida, de 4 en 4 bytes; cada trozo que llega la hace avanzar. */
function server(start: Partial<VideoUploadDto> = {}) {
  let state = uploadSession({ squadId: SQUAD, matchId: MATCH, sizeBytes: 10, chunkSize: 4, totalChunks: 3, ...start });
  const chunks: { index: number; size: number }[] = [];
  sendChunk.mockImplementation(async (_squadId, _uploadId, index, chunk, onProgress) => {
    onProgress(chunk.size);
    chunks.push({ index, size: chunk.size });
    state = { ...state, receivedBytes: state.receivedBytes + chunk.size, nextChunk: index + 1 };
    return state;
  });
  const begin = vi.spyOn(api.videos, 'beginUpload').mockImplementation(async () => state);
  const session = vi.spyOn(api.videos, 'uploadSession').mockImplementation(async () => state);
  const video = matchVideo({ squadId: SQUAD, matchId: MATCH });
  const complete = vi.spyOn(api.videos, 'completeUpload').mockResolvedValue(video);
  const cancel = vi.spyOn(api.videos, 'cancelUpload').mockResolvedValue(true);
  return { chunks, begin, session, complete, cancel, video, get state() { return state; } };
}

beforeEach(() => {
  setActivePinia(createPinia());
  storeSession();
  sendChunk.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('subida de vídeo por trozos', () => {
  it('abre la subida, manda los trozos en orden y la completa', async () => {
    const api = server();
    const upload = useVideoUploadStore();

    await upload.start(job());

    expect(api.begin).toHaveBeenCalledWith(SQUAD, MATCH, { part: 'Full', fileName: 'partido.mp4', contentType: 'video/mp4', sizeBytes: 10 });
    expect(api.chunks).toEqual([{ index: 0, size: 4 }, { index: 1, size: 4 }, { index: 2, size: 2 }]);
    expect(api.complete).toHaveBeenCalledWith(SQUAD, api.state.uploadId);
    expect(upload.status).toBe('done');
    expect(upload.percent).toBe(100);
    expect(upload.result).toEqual(api.video);
    expect(upload.lastCompleted).toEqual(api.video);
    // Terminada, ya no hay nada que continuar.
    expect(rememberedUpload(SQUAD, MATCH)).toBeNull();
  });

  it('mientras sube, recuerda la subida para continuarla si se recarga la pestaña', async () => {
    const api = server();
    let release!: () => void;
    sendChunk.mockImplementationOnce(() => new Promise((_resolve, reject) => { release = () => reject(new DOMException('', 'AbortError')); }));
    const upload = useVideoUploadStore();

    void upload.start(job());
    await vi.waitFor(() => expect(sendChunk).toHaveBeenCalled());

    expect(upload.status).toBe('uploading');
    expect(upload.active).toBe(true);
    expect(rememberedUpload(SQUAD, MATCH)).toEqual({ uploadId: api.state.uploadId, fileName: 'partido.mp4', sizeBytes: 10, part: 'Full' });
    expect(isResumable(SQUAD, MATCH, videoFile())).toBe(true);
    expect(isResumable(SQUAD, MATCH, videoFile('otro contenido', 'otro.mp4'))).toBe(false);
    release();
  });

  it('con el mismo archivo continúa la subida a medias donde se quedó', async () => {
    const api = server({ receivedBytes: 8, nextChunk: 2 });
    localStorage.setItem(`tt.video-upload.${SQUAD}.${MATCH}`, JSON.stringify({ uploadId: api.state.uploadId, fileName: 'partido.mp4', sizeBytes: 10, part: 'Full' }));
    const upload = useVideoUploadStore();

    await upload.start(job());

    expect(api.begin).not.toHaveBeenCalled();
    expect(api.session).toHaveBeenCalledWith(SQUAD, api.state.uploadId);
    expect(api.chunks).toEqual([{ index: 2, size: 2 }]);
    expect(upload.status).toBe('done');
  });

  it('si la subida a medias ya no existe en la API, empieza otra', async () => {
    const api = server();
    localStorage.setItem(`tt.video-upload.${SQUAD}.${MATCH}`, JSON.stringify({ uploadId: 'caducada', fileName: 'partido.mp4', sizeBytes: 10, part: 'Full' }));
    api.session.mockRejectedValueOnce(new ApiError(404, {}));
    const upload = useVideoUploadStore();

    await upload.start(job());

    expect(api.begin).toHaveBeenCalledOnce();
    expect(upload.status).toBe('done');
  });

  it('reintenta un trozo que falla por la red, cada vez más espaciado', async () => {
    vi.useFakeTimers();
    const api = server();
    const network = new ApiError(0, { detail: 'Se ha perdido la conexión durante la subida.' });
    const ok = sendChunk.getMockImplementation()!;
    sendChunk.mockRejectedValueOnce(network).mockRejectedValueOnce(network).mockImplementation(ok);
    const upload = useVideoUploadStore();

    const done = upload.start(job());
    await vi.advanceTimersByTimeAsync(999);
    expect(sendChunk).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(sendChunk).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2_000);
    await done;

    expect(api.chunks.map((c) => c.index)).toEqual([0, 1, 2]);
    expect(upload.status).toBe('done');
  });

  it('si la API ya tenía el trozo (se perdió la respuesta), sigue por donde dice la API', async () => {
    const api = server();
    const ok = sendChunk.getMockImplementation()!;
    // El trozo 0 llegó pero la respuesta no: la API dice que espera el 1.
    sendChunk.mockImplementationOnce(async () => {
      await ok(SQUAD, api.state.uploadId, 0, new Blob(['0123']), () => undefined);
      throw new ApiError(409, { code: 'video.chunk_out_of_order' });
    });
    const upload = useVideoUploadStore();

    await upload.start(job());

    expect(api.session).toHaveBeenCalled();
    expect(api.chunks.map((c) => c.index)).toEqual([0, 1, 2]);
    expect(upload.status).toBe('done');
  });

  it('si no se puede ni empezar, queda fallida con el motivo', async () => {
    server().begin.mockRejectedValue(new ApiError(409, { detail: 'No queda espacio de vídeo en el club.' }));
    const upload = useVideoUploadStore();

    await upload.start(job());

    expect(upload.status).toBe('failed');
    expect(upload.error).toBe('No queda espacio de vídeo en el club.');
    expect(upload.active).toBe(false);
  });

  it('si se corta a mitad tras los reintentos, queda en pausa para reanudarla', async () => {
    vi.useFakeTimers();
    server();
    sendChunk.mockRejectedValue(new ApiError(503, { detail: 'Servicio no disponible' }));
    const upload = useVideoUploadStore();

    const done = upload.start(job());
    await vi.advanceTimersByTimeAsync(1_000 + 2_000 + 4_000 + 8_000);
    await done;

    expect(sendChunk).toHaveBeenCalledTimes(5);
    expect(upload.status).toBe('paused');
    expect(upload.error).toBe('Servicio no disponible');
    expect(upload.active).toBe(true);
  });

  it('pausar corta el trozo en vuelo y reanudar pregunta por dónde va', async () => {
    const api = server();
    const ok = sendChunk.getMockImplementation()!;
    sendChunk.mockImplementationOnce((_s, _u, _i, _c, _p, signal) => new Promise((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new DOMException('Subida cancelada', 'AbortError')));
    }));
    const upload = useVideoUploadStore();

    const first = upload.start(job());
    await vi.waitFor(() => expect(sendChunk).toHaveBeenCalledOnce());
    upload.pause();
    await first;
    expect(upload.status).toBe('paused');
    expect(upload.speed).toBe(0);

    sendChunk.mockImplementation(ok);
    await upload.resume();

    expect(api.session).toHaveBeenCalledWith(SQUAD, api.state.uploadId);
    expect(api.chunks.map((c) => c.index)).toEqual([0, 1, 2]);
    expect(upload.status).toBe('done');
  });

  it('cancelar borra la subida en la API y la olvida', async () => {
    const api = server();
    sendChunk.mockImplementationOnce((_s, _u, _i, _c, _p, signal) => new Promise((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new DOMException('Subida cancelada', 'AbortError')));
    }));
    const upload = useVideoUploadStore();

    const running = upload.start(job());
    await vi.waitFor(() => expect(sendChunk).toHaveBeenCalledOnce());
    await upload.cancel();
    await running;

    expect(api.cancel).toHaveBeenCalledWith(SQUAD, api.state.uploadId);
    expect(upload.status).toBe('idle');
    expect(upload.job).toBeNull();
    expect(rememberedUpload(SQUAD, MATCH)).toBeNull();
  });

  it('solo hay una subida a la vez', async () => {
    server();
    sendChunk.mockImplementation(() => new Promise(() => undefined));
    const upload = useVideoUploadStore();

    void upload.start(job());
    await vi.waitFor(() => expect(upload.status).toBe('uploading'));

    await expect(upload.start({ ...job(videoFile('x', 'otro.mp4')), matchId: 'match-2' })).rejects.toThrow(/Ya se está subiendo el vídeo de CD Vallobín vs Real Titánico/);
    expect(upload.isFor(SQUAD, MATCH)).toBe(true);
  });

  it('al cerrar la sesión la subida se para y el panel desaparece', async () => {
    server();
    sendChunk.mockImplementation((_s, _u, _i, _c, _p, signal) => new Promise((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new DOMException('Subida cancelada', 'AbortError')));
    }));
    vi.spyOn(api.auth, 'logout').mockResolvedValue(undefined);
    const upload = useVideoUploadStore();

    void upload.start(job());
    await vi.waitFor(() => expect(upload.status).toBe('uploading'));
    useAuthStore().logout();
    await vi.waitFor(() => expect(upload.job).toBeNull());

    expect(upload.status).toBe('idle');
  });

  it('una subida terminada se puede cerrar; una activa, no', async () => {
    server();
    const upload = useVideoUploadStore();

    await upload.start(job());
    upload.dismiss();

    expect(upload.job).toBeNull();
    expect(upload.status).toBe('idle');
  });

  it('forgetUpload olvida la subida a medias de un partido', () => {
    localStorage.setItem(`tt.video-upload.${SQUAD}.${MATCH}`, JSON.stringify({ uploadId: 'u', fileName: 'a.mp4', sizeBytes: 1, part: 'Full' }));

    forgetUpload(SQUAD, MATCH);

    expect(rememberedUpload(SQUAD, MATCH)).toBeNull();
  });
});
