import type { Page, Request } from '@playwright/test';

/**
 * La API simulada de un test: cada ruta («GET /api/seasons», «POST /api/box-office/:token/entries») responde lo que diga
 * su manejador, y lo que nadie atiende responde 404 y queda apuntado en `unhandled` (para verlo si un test falla).
 * Todas las peticiones quedan en `calls`, con su cuerpo, para comprobar lo que mandó la web.
 */
export interface ApiCall {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
  headers: Record<string, string>;
}

export interface ApiReply {
  status?: number;
  body?: unknown;
}

type Handler = (call: ApiCall, params: Record<string, string>) => ApiReply | unknown | Promise<ApiReply | unknown>;

/** Una respuesta con estado (los manejadores que devuelven otra cosa responden 200 con eso como JSON). */
export const reply = (status: number, body?: unknown): ApiReply & { __reply: true } => ({ status, body, __reply: true });
const isReply = (value: unknown): value is ApiReply => !!value && typeof value === 'object' && '__reply' in value;

const API = /^https?:\/\/(api|media)\.e2e\.test(\/.*)$/;

function compile(route: string) {
  const [method, pattern] = route.split(' ') as [string, string];
  const names: string[] = [];
  const regex = new RegExp(`^${pattern.replace(/:(\w+)/g, (_m, name: string) => { names.push(name); return '([^/]+)'; })}$`);
  return { method, match: (path: string) => regex.exec(path), names };
}

function parse(request: Request): ApiCall {
  const url = new URL(request.url());
  let body: unknown = request.postData();
  try { body = request.postDataJSON(); } catch { /* sin cuerpo JSON */ }
  return { method: request.method(), path: url.pathname, query: url.searchParams, body, headers: request.headers() };
}

// La web está en otro origen que la API simulada, como en desarrollo: las respuestas llevan los permisos de CORS (con la
// cookie de la sesión en /api/auth).
const cors = (call: ApiCall) => ({ 'Access-Control-Allow-Origin': call.headers.origin ?? '*', 'Access-Control-Allow-Credentials': 'true' });

/** Lo que pide cualquier página al abrirse, con respuestas neutras (sin banner de cookies: sin política que aceptar). */
export const baseHandlers: Record<string, Handler> = {
  'GET /api/seasons': () => [{ id: 'season-2026', label: '2026-27', startsOn: '2026-07-01', endsOn: '2027-06-30', isCurrent: true }],
  'GET /api/competitions': () => [],
  'GET /api/referees/categories': () => [],
};

export async function mockApi(page: Page, handlers: Record<string, Handler> = {}) {
  const routes = Object.entries({ ...baseHandlers, ...handlers }).map(([route, handler]) => ({ ...compile(route), handler }));
  const calls: ApiCall[] = [];
  const unhandled: string[] = [];
  let offline = false;

  await page.route(API, async (route) => {
    const call = parse(route.request());
    calls.push(call);
    if (offline) {
      await route.abort('internetdisconnected');
      return;
    }
    for (const candidate of routes) {
      if (candidate.method !== call.method) continue;
      const found = candidate.match(call.path);
      if (!found) continue;
      const params = Object.fromEntries(candidate.names.map((name, i) => [name, decodeURIComponent(found[i + 1]!)]));
      const result = await candidate.handler(call, params);
      const { status = 200, body = null } = isReply(result) ? result : { body: result };
      await route.fulfill({
        status,
        contentType: 'application/json',
        headers: cors(call),
        body: body === null || body === undefined ? '' : JSON.stringify(body),
      });
      return;
    }
    unhandled.push(`${call.method} ${call.path}`);
    await route.fulfill({ status: 404, contentType: 'application/json', headers: cors(call), body: JSON.stringify({ status: 404, title: 'No simulado en el test' }) });
  });

  /** Las llamadas a una ruta («POST /api/auth/login»). */
  const callsTo = (route: string) => {
    const { method, match } = compile(route);
    return calls.filter((c) => c.method === method && match(c.path));
  };

  /**
   * Corta (o devuelve) la conexión. Las rutas simuladas no pasan por la red, así que no basta con `context.setOffline`:
   * mientras dure, cada petición a la API falla como sin cobertura, y el navegador avisa con `offline` / `online`.
   */
  const setOffline = async (value: boolean) => {
    offline = value;
    await page.context().setOffline(value);
  };

  return { calls, unhandled, callsTo, setOffline };
}

const base64Url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** Un token con el formato de la API (la web solo lee su contenido, no la firma). */
export function fakeJwt(payload: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000);
  return `${base64Url({ alg: 'HS256', typ: 'JWT' })}.${base64Url({ sid: 'sesion-e2e', iat: now, exp: now + 900, email: 'pepe@vallobin.es', ...payload })}.firma`;
}
