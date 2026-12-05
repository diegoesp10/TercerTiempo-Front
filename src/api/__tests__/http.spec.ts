import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { apiBaseUrl, ApiError, clearHttpCache, errorMessage, http, httpBlob, mediaBaseUrl, prefetch, revalidated, sessionCall, staleReads } from '@/api/http';
import { useAdminSessionStore } from '@/stores/adminSession';
import { useAuthStore } from '@/stores/auth';
import { useLoadingStore } from '@/stores/loading';
import { useSeasonStore } from '@/stores/season';
import { authResponse, fakeJwt, jsonResponse, storeSession } from '@/test/factories';

/** fetch de mentira: cada llamada responde lo que diga `respond` (por defecto, {} con 200). */
function stubFetch(respond: (url: string, init: RequestInit) => Response | Promise<Response> = () => jsonResponse({})) {
  const fetch = vi.fn<(input: string, init: RequestInit) => Promise<Response>>((input, init) => Promise.resolve(respond(String(input), init)));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

const headersOf = (fetch: ReturnType<typeof stubFetch>, call = 0) => (fetch.mock.calls[call]?.[1].headers ?? {}) as Record<string, string>;

/** Una promesa que el test resuelve cuando quiere (una respuesta que tarda). */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

beforeEach(() => {
  setActivePinia(createPinia());
  clearHttpCache();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('http: la petición que sale', () => {
  it('pide al origen de la API con Accept JSON, sin token ni temporada si no hay sesión', async () => {
    const fetch = stubFetch(() => jsonResponse({ ok: true }));

    await expect(http('/api/seasons')).resolves.toEqual({ ok: true });

    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(`${apiBaseUrl}/api/seasons`);
    expect(init.method).toBe('GET');
    expect(init.credentials).toBe('same-origin');
    expect(headersOf(fetch)).toEqual({ Accept: 'application/json' });
  });

  it('lleva el token de la sesión y la temporada elegida', async () => {
    const { token } = storeSession();
    useSeasonStore().selectedId = 'season-2025';
    const fetch = stubFetch();

    await http('/api/squads/mine');

    expect(headersOf(fetch)).toMatchObject({ Authorization: `Bearer ${token}`, 'X-Season': 'season-2025' });
  });

  it('las lecturas públicas (anonymous) no llevan token aunque haya sesión', async () => {
    storeSession();
    const fetch = stubFetch();

    await http('/api/referees/categories', { anonymous: true });

    expect(headersOf(fetch).Authorization).toBeUndefined();
  });

  it('un token propio (administración) sustituye al de la sesión', async () => {
    storeSession();
    const fetch = stubFetch();

    await http('/api/admin/jobs', { token: 'admin-token' });

    expect(headersOf(fetch).Authorization).toBe('Bearer admin-token');
  });

  it('sin cuenta abierta, la sesión del administrador sirve para leer', async () => {
    useAdminSessionStore().session = { token: 'admin-token', userName: 'admin', expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
    const fetch = stubFetch();

    await http('/api/squads/abc');

    expect(headersOf(fetch).Authorization).toBe('Bearer admin-token');
  });

  it('manda los objetos como JSON', async () => {
    const fetch = stubFetch();

    await http('/api/squads', { method: 'POST', body: { name: 'Primer equipo' } });

    const [, init] = fetch.mock.calls[0]!;
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"name":"Primer equipo"}');
    expect(headersOf(fetch)['Content-Type']).toBe('application/json');
  });

  it('manda los FormData tal cual, sin Content-Type (el navegador pone el multipart)', async () => {
    const fetch = stubFetch();
    const body = new FormData();
    body.append('part', 'Full');

    await http('/api/players/me/photo', { method: 'POST', body });

    expect(fetch.mock.calls[0]![1].body).toBe(body);
    expect(headersOf(fetch)['Content-Type']).toBeUndefined();
  });

  it('lo de /media va al servicio de vídeo y lo de /api/auth lleva la cookie', async () => {
    const fetch = stubFetch();

    await http('/media/squads/s1/video-space');
    await http('/api/auth/login', { method: 'POST', body: {} });

    expect(fetch.mock.calls[0]![0]).toBe(`${mediaBaseUrl}/media/squads/s1/video-space`);
    expect(fetch.mock.calls[1]![1].credentials).toBe('include');
  });

  it('una respuesta vacía (204) se lee como null', async () => {
    stubFetch(() => new Response(null, { status: 204 }));

    await expect(http('/api/alerts/x/read', { method: 'POST' })).resolves.toBeNull();
  });
});

describe('http: errores', () => {
  it('convierte el ProblemDetails de la API en un ApiError con su código y los errores por campo', async () => {
    stubFetch(() =>
      jsonResponse({ status: 400, title: 'Datos no válidos', detail: 'Revisa el dorsal.', code: 'squad.invalid_number', errors: { shirtNumber: ['Ya lo lleva otro'] } }, 400),
    );

    const error = await http('/api/squads/s1/players', { method: 'POST', body: {} }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.status).toBe(400);
    expect(apiError.message).toBe('Revisa el dorsal.');
    expect(apiError.code).toBe('squad.invalid_number');
    expect(apiError.fieldErrors).toEqual({ shirtNumber: ['Ya lo lleva otro'] });
  });

  it('sin cuerpo, el error lleva el estado y su texto', async () => {
    stubFetch(() => jsonResponse(null, 403, 'Forbidden'));

    const error = (await http('/api/clubs/me').catch((e: unknown) => e)) as ApiError;

    expect(error.status).toBe(403);
    expect(error.message).toBe('Forbidden');
    expect(error.code).toBeNull();
    expect(error.fieldErrors).toEqual({});
  });

  it('sin conexión da un ApiError 0 que lo explica (distinto para el vídeo)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));

    const apiError = (await http('/api/seasons').catch((e: unknown) => e)) as ApiError;
    const mediaError = (await http('/media/videos/v1/ticket', { method: 'POST' }).catch((e: unknown) => e)) as ApiError;

    expect(apiError.status).toBe(0);
    expect(apiError.message).toMatch(/No hemos podido conectar con Atilen/);
    expect(mediaError.message).toMatch(/servicio de vídeo/);
  });

  it('una respuesta que no es JSON se da por un 502', async () => {
    stubFetch(() => new Response('<html>proxy</html>', { status: 200 }));

    const error = (await http('/api/seasons').catch((e: unknown) => e)) as ApiError;

    expect(error.status).toBe(502);
    expect(error.problem.title).toBe('Respuesta inesperada');
  });

  it('errorMessage da el texto de cualquier error', () => {
    expect(errorMessage(new ApiError(409, { detail: 'Ya existe.' }))).toBe('Ya existe.');
    expect(errorMessage(new Error('Fallo'))).toBe('Fallo');
    expect(errorMessage('raro')).toBe('Se ha producido un error inesperado.');
  });
});

describe('http: tiempo máximo', () => {
  /** AbortSignal.timeout a mano: el test decide cuándo vence, y fetch se corta como en el navegador. */
  function controlTimeout() {
    const controllers: AbortController[] = [];
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
      const controller = new AbortController();
      controllers.push(controller);
      return controller.signal;
    });
    const expire = () => controllers.forEach((c) => c.abort(new DOMException('signal timed out', 'TimeoutError')));
    return { timeout, expire };
  }

  /** fetch que no contesta nunca, salvo que su señal lo corte. */
  function hangingFetch() {
    return stubFetch((_url, init) => new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(init.signal!.reason), { once: true });
    }));
  }

  it('una lectura sale con una señal de 20 s', async () => {
    const { timeout } = controlTimeout();
    const fetch = stubFetch();

    await http('/api/seasons');

    expect(timeout).toHaveBeenCalledWith(20_000);
    expect(fetch.mock.calls[0]![1].signal).toBeInstanceOf(AbortSignal);
  });

  it('las escrituras no se cortan: podrían haberse hecho igual en la API', async () => {
    const { timeout } = controlTimeout();
    const fetch = stubFetch();

    await http('/api/squads/s1/players', { method: 'POST', body: {} });

    expect(timeout).not.toHaveBeenCalled();
    expect(fetch.mock.calls[0]![1].signal).toBeUndefined();
  });

  it('si no contesta a tiempo, un ApiError 0 que lo explica (distinto para el vídeo) y la barra de carga se apaga', async () => {
    const { expire } = controlTimeout();
    const fetch = hangingFetch();
    const loading = useLoadingStore();

    const reading = http('/api/seasons').catch((e: unknown) => e);
    const media = http('/media/clubs/me/storage').catch((e: unknown) => e);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(loading.active).toBe(true);
    expire();
    const apiError = (await reading) as ApiError;
    const mediaError = (await media) as ApiError;

    expect(apiError).toBeInstanceOf(ApiError);
    expect(apiError.status).toBe(0);
    expect(apiError.message).toMatch(/Atilen está tardando demasiado en responder/);
    expect(mediaError.message).toMatch(/servicio de vídeo está tardando demasiado/);
    expect(loading.active).toBe(false);
  });

  it('una lectura cortada no se queda compartida: la siguiente sale de nuevo', async () => {
    const { expire } = controlTimeout();
    const hanging = hangingFetch();

    const first = http('/api/seasons').catch((e: unknown) => e);
    await vi.waitFor(() => expect(hanging).toHaveBeenCalledOnce());
    expire();
    await first;
    const fetch = stubFetch(() => jsonResponse({ ok: true }));

    await expect(http('/api/seasons')).resolves.toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledOnce();
  });
});

describe('http: sesión caducada', () => {
  it('ante un 401 renueva la sesión y repite la petición una vez con el token nuevo', async () => {
    const { token } = storeSession();
    const fresh = fakeJwt({ sid: 'session-1', jti: 'nuevo' });
    const refresh = vi.spyOn(api.auth, 'refresh').mockResolvedValue(authResponse({ accessToken: fresh }));
    const fetch = stubFetch((_url, init) =>
      (init.headers as Record<string, string>).Authorization === `Bearer ${token}`
        ? jsonResponse({ status: 401, code: 'auth.session_expired' }, 401)
        : jsonResponse({ squads: 2 }),
    );

    await expect(http('/api/squads/mine')).resolves.toEqual({ squads: 2 });

    expect(refresh).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(headersOf(fetch, 1).Authorization).toBe(`Bearer ${fresh}`);
    expect(useAuthStore().token).toBe(fresh);
  });

  it('si la sesión ya no se renueva, la olvida y devuelve el 401', async () => {
    storeSession();
    vi.spyOn(api.auth, 'refresh').mockResolvedValue(null);
    stubFetch(() => jsonResponse({ status: 401, code: 'auth.session_expired' }, 401));

    const error = (await http('/api/squads/mine').catch((e: unknown) => e)) as ApiError;
    const auth = useAuthStore();

    expect(error.status).toBe(401);
    expect(auth.token).toBeNull();
    expect(auth.expired).toBe(true);
    expect(localStorage.getItem('tt.token')).toBeNull();
  });

  it('un 401 con otro código (contraseña mal escrita) no renueva, pero cierra esa sesión', async () => {
    storeSession();
    const refresh = vi.spyOn(api.auth, 'refresh');
    stubFetch(() => jsonResponse({ status: 401, code: 'auth.invalid_password' }, 401));

    await expect(http('/api/auth/password', { method: 'PUT', body: {} })).rejects.toBeInstanceOf(ApiError);

    expect(refresh).not.toHaveBeenCalled();
    expect(useAuthStore().token).toBeNull();
  });

  it('con el token ya caducado lo renueva antes de pedir nada', async () => {
    const { token } = storeSession({ untilMs: Date.now() - 1_000 });
    const fresh = fakeJwt({ jti: 'renovado' });
    vi.spyOn(api.auth, 'refresh').mockResolvedValue(authResponse({ accessToken: fresh }));
    const fetch = stubFetch();

    await http('/api/squads/mine');

    expect(fetch).toHaveBeenCalledOnce();
    expect(headersOf(fetch).Authorization).toBe(`Bearer ${fresh}`);
    expect(headersOf(fetch).Authorization).not.toBe(`Bearer ${token}`);
  });

  it('si no se puede renovar por falta de conexión, falla con el error de conexión sin pedir nada', async () => {
    storeSession({ untilMs: Date.now() - 1_000 });
    vi.spyOn(api.auth, 'refresh').mockRejectedValue(new ApiError(0, { title: 'Sin conexión' }));
    const fetch = stubFetch();

    const error = (await http('/api/squads/mine').catch((e: unknown) => e)) as ApiError;

    expect(error.status).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
    expect(useAuthStore().token).not.toBeNull();
  });

  it('el token caducado del administrador cierra su sesión', async () => {
    const admin = useAdminSessionStore();
    admin.session = { token: 'admin-token', userName: 'admin', expiresAt: new Date(Date.now() + 10_000).toISOString() };
    const fetch = stubFetch();

    const error = (await http('/api/admin/jobs', { token: 'admin-token' }).catch((e: unknown) => e)) as ApiError;

    expect(error.status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
    expect(admin.session).toBeNull();
  });
});

describe('http: barra de carga', () => {
  it('cada petición enciende la barra con su descripción mientras dura', async () => {
    const pending = deferred<Response>();
    stubFetch(() => pending.promise);
    const loading = useLoadingStore();

    const request = http('/api/auth/login', { method: 'POST', body: {} });
    await vi.waitFor(() => expect(loading.current).toBe('Entrando'));
    pending.resolve(jsonResponse({}));
    await request;

    expect(loading.active).toBe(false);
  });

  it('las silenciosas (sondeos) no la encienden', async () => {
    const pending = deferred<Response>();
    stubFetch(() => pending.promise);
    const loading = useLoadingStore();

    const request = http('/api/alerts', { silent: true });
    await Promise.resolve();

    expect(loading.pending).toBe(0);
    pending.resolve(jsonResponse({}));
    await request;
  });
});

describe('http: lecturas compartidas y caché', () => {
  it('dos lecturas iguales a la vez comparten una sola petición', async () => {
    const pending = deferred<Response>();
    const fetch = stubFetch(() => pending.promise);

    const first = http('/api/squads/s1');
    const second = http('/api/squads/s1');
    pending.resolve(jsonResponse({ id: 's1' }));

    await expect(Promise.all([first, second])).resolves.toEqual([{ id: 's1' }, { id: 's1' }]);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('sin cacheMs, cada lectura terminada se vuelve a pedir', async () => {
    const fetch = stubFetch();

    await http('/api/squads/s1');
    await http('/api/squads/s1');

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('con cacheMs reutiliza la respuesta mientras dura y la vuelve a pedir después', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let n = 0;
    const fetch = stubFetch(() => jsonResponse({ n: ++n }));

    await expect(http('/api/trainings/catalog', { cacheMs: 60_000 })).resolves.toEqual({ n: 1 });
    vi.advanceTimersByTime(59_000);
    await expect(http('/api/trainings/catalog', { cacheMs: 60_000 })).resolves.toEqual({ n: 1 });
    vi.advanceTimersByTime(2_000);
    await expect(http('/api/trainings/catalog', { cacheMs: 60_000 })).resolves.toEqual({ n: 2 });

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('la caché es por temporada', async () => {
    const fetch = stubFetch();
    const season = useSeasonStore();

    await http('/api/squads/s1/stats', { cacheMs: 60_000 });
    season.selectedId = 'season-2025';
    await http('/api/squads/s1/stats', { cacheMs: 60_000 });

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('guardar algo vacía la caché salvo las listas de referencia', async () => {
    const fetch = stubFetch();

    await http('/api/squads/s1/stats', { cacheMs: 60_000 });
    await http('/api/squads/injury-types', { cacheMs: 60_000, reference: true });
    await http('/api/squads/s1/injuries', { method: 'POST', body: {} });
    await http('/api/squads/s1/stats', { cacheMs: 60_000 });
    await http('/api/squads/injury-types', { cacheMs: 60_000, reference: true });

    const reads = fetch.mock.calls.map(([url]) => String(url).replace(apiBaseUrl, ''));
    expect(reads).toEqual(['/api/squads/s1/stats', '/api/squads/injury-types', '/api/squads/s1/injuries', '/api/squads/s1/stats']);
  });

  it('las escrituras con keepCache (el latido) no vacían la caché', async () => {
    const fetch = stubFetch();

    await http('/api/squads/s1/stats', { cacheMs: 60_000 });
    await http('/api/presence', { method: 'POST', body: {}, keepCache: true });
    await http('/api/squads/s1/stats', { cacheMs: 60_000 });

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('una lectura en vuelo al guardar no se reutiliza para las lecturas de después', async () => {
    const slow = deferred<Response>();
    let reads = 0;
    const fetch = stubFetch((url) => (url.endsWith('/stats') && ++reads === 1 ? slow.promise : jsonResponse({ fresh: true })));

    const before = http('/api/squads/s1/stats');
    await http('/api/squads/s1/injuries', { method: 'POST', body: {} });
    const after = http('/api/squads/s1/stats');
    slow.resolve(jsonResponse({ fresh: false }));

    await expect(before).resolves.toEqual({ fresh: false });
    await expect(after).resolves.toEqual({ fresh: true });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('con staleMs devuelve al momento lo anterior y lo vuelve a pedir por detrás', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let n = 0;
    const fetch = stubFetch(() => jsonResponse({ n: ++n }));

    await expect(http('/api/squads/s1', { staleMs: 300_000 })).resolves.toEqual({ n: 1 });
    vi.advanceTimersByTime(10_000);
    const before = staleReads();
    await expect(http('/api/squads/s1', { staleMs: 300_000 })).resolves.toEqual({ n: 1 });
    expect(staleReads()).toBe(before + 1);

    await revalidated();
    await expect(http('/api/squads/s1', { staleMs: 300_000 })).resolves.toEqual({ n: 2 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('clearHttpCache olvida todo lo guardado', async () => {
    const fetch = stubFetch();

    await http('/api/seasons', { cacheMs: 60_000, reference: true });
    clearHttpCache();
    await http('/api/seasons', { cacheMs: 60_000, reference: true });

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('prefetch adelanta una lectura y la primera lectura igual se queda con su respuesta', async () => {
    const fetch = stubFetch(() => jsonResponse({ id: 's1' }));

    prefetch('/api/squads/s1');
    await expect(http('/api/squads/s1')).resolves.toEqual({ id: 's1' });

    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0]![1].headers).toMatchObject({ Accept: 'application/json' });
  });
});

describe('sessionCall y httpBlob', () => {
  it('renovar sin sesión (204) da null; con ella, la sesión nueva', async () => {
    const session = authResponse();
    const fetch = stubFetch((url) => (url.endsWith('/refresh') ? new Response(null, { status: 204 }) : jsonResponse(session)));

    await expect(sessionCall('/api/auth/refresh')).resolves.toBeNull();
    await expect(sessionCall('/api/auth/logout', 'token-1')).resolves.toEqual(session);

    expect(fetch.mock.calls[0]![1]).toMatchObject({ method: 'POST', credentials: 'include' });
    expect(headersOf(fetch, 1).Authorization).toBe('Bearer token-1');
  });

  it('un error al renovar es un ApiError', async () => {
    stubFetch(() => jsonResponse({ title: 'Demasiadas peticiones' }, 429));

    await expect(sessionCall('/api/auth/refresh')).rejects.toMatchObject({ status: 429, message: 'Demasiadas peticiones' });
  });

  it('httpBlob pide el archivo con el token y un 401 cierra la sesión', async () => {
    const { token } = storeSession();
    const fetch = stubFetch((url) => (url.includes('ok') ? new Response(new Blob(['png'])) : new Response(null, { status: 401 })));

    const blob = await httpBlob('/api/players/p1/photo/ok');
    expect(await blob.text()).toBe('png');
    expect(headersOf(fetch).Authorization).toBe(`Bearer ${token}`);

    await expect(httpBlob('/api/players/p1/photo/gone')).rejects.toMatchObject({ status: 401 });
    expect(useAuthStore().token).toBeNull();
  });
});
