import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, mediaBaseUrl } from '@/api/http';
import { uploadVideoChunk } from '@/api/videoUpload';
import { useAuthStore } from '@/stores/auth';
import { storeSession, uploadSession } from '@/test/factories';

/** XMLHttpRequest de mentira: el test decide cómo acaba cada envío. */
class FakeXhr {
  static sent: FakeXhr[] = [];
  method = '';
  url = '';
  headers: Record<string, string> = {};
  body: unknown = null;
  status = 0;
  statusText = '';
  responseText = '';
  upload: { onprogress: ((event: { lengthComputable: boolean; loaded: number }) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  open(method: string, url: string) { this.method = method; this.url = url; }
  setRequestHeader(name: string, value: string) { this.headers[name] = value; }
  send(body: unknown) { this.body = body; FakeXhr.sent.push(this); }
  abort() { this.onabort?.(); }
  respond(status: number, body: unknown) {
    this.status = status;
    this.responseText = body === null ? '' : JSON.stringify(body);
    this.onload?.();
  }
}

const lastXhr = () => FakeXhr.sent.at(-1)!;

beforeEach(() => {
  setActivePinia(createPinia());
  FakeXhr.sent = [];
  vi.stubGlobal('XMLHttpRequest', FakeXhr);
});

describe('envío de un trozo de vídeo', () => {
  it('lo manda al servicio de vídeo con el token del momento y avisa del avance', async () => {
    const { token } = storeSession();
    const progress = vi.fn();
    const chunk = new Blob(['0123']);
    const answer = uploadSession({ receivedBytes: 4, nextChunk: 1 });

    const sending = uploadVideoChunk('squad-1', 'upload-1', 0, chunk, progress);
    await vi.waitFor(() => expect(FakeXhr.sent).toHaveLength(1));
    const xhr = lastXhr();
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 2 });
    xhr.upload.onprogress?.({ lengthComputable: false, loaded: 3 });
    xhr.respond(200, answer);

    await expect(sending).resolves.toEqual(answer);
    expect(xhr.method).toBe('PUT');
    expect(xhr.url).toBe(`${mediaBaseUrl}/media/squads/squad-1/video-uploads/upload-1/chunks/0`);
    expect(xhr.headers).toEqual({ 'Content-Type': 'application/octet-stream', Accept: 'application/json', Authorization: `Bearer ${token}` });
    expect(xhr.body).toBe(chunk);
    expect(progress).toHaveBeenCalledOnce();
    expect(progress).toHaveBeenCalledWith(2);
  });

  it('un error de la API llega como ApiError; un 401 cierra la sesión', async () => {
    storeSession();

    const conflict = uploadVideoChunk('s', 'u', 3, new Blob(['x']), () => undefined);
    await vi.waitFor(() => expect(FakeXhr.sent).toHaveLength(1));
    lastXhr().respond(409, { detail: 'Trozo fuera de orden', code: 'video.chunk_out_of_order' });
    await expect(conflict).rejects.toMatchObject({ status: 409, code: 'video.chunk_out_of_order' });

    const expired = uploadVideoChunk('s', 'u', 3, new Blob(['x']), () => undefined);
    await vi.waitFor(() => expect(FakeXhr.sent).toHaveLength(2));
    lastXhr().respond(401, null);
    await expect(expired).rejects.toBeInstanceOf(ApiError);
    expect(useAuthStore().token).toBeNull();
  });

  it('sin conexión es un ApiError 0, y cancelar es un AbortError', async () => {
    storeSession();

    const offline = uploadVideoChunk('s', 'u', 0, new Blob(['x']), () => undefined);
    await vi.waitFor(() => expect(FakeXhr.sent).toHaveLength(1));
    lastXhr().onerror?.();
    await expect(offline).rejects.toMatchObject({ status: 0 });

    const controller = new AbortController();
    const cancelled = uploadVideoChunk('s', 'u', 0, new Blob(['x']), () => undefined, controller.signal);
    await vi.waitFor(() => expect(FakeXhr.sent).toHaveLength(2));
    controller.abort();
    await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' });
  });
});
