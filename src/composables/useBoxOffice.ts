import { computed, getCurrentScope, onScopeDispose, ref, shallowRef, watch } from 'vue';
import { api } from '@/api';
import { ApiError, errorMessage } from '@/api/http';
import { useLivePoll } from '@/composables/useLivePoll';
import type { BoxOfficeDto, BoxOfficeOperationInput, BoxOfficeTarget, TicketTypeInput } from '@/types/attendance';

// Lo que se guarda en el navegador para la taquilla (la política de cookies lo explica sin dar el nombre): qué móvil es
// (para sus cifras y las de las otras puertas), los toques que aún no han llegado al servidor y los que se pueden deshacer.
const DEVICE_KEY = 'tt.box-office.device';
const queueKey = (scope: string) => `tt.box-office.queue.${scope}`;
const undoKey = (scope: string) => `tt.box-office.undo.${scope}`;

// Lo que acepta la API de una vez; los toques seguidos se juntan en una sola petición.
const MAX_BATCH = 500;
const SEND_DELAY_MS = 350;
const MAX_UNDO = 100;
// La huella se pregunta a menudo (es ligera y va fuera del límite de llamadas): así se ve lo de las otras puertas.
const STAMP_EVERY_MS = 5_000;
// Sin conexión, se vuelve a probar cada vez más espaciado, y en cuanto el navegador dice que la hay.
const RETRY_MS = [2_000, 4_000, 8_000, 15_000, 30_000];

/** Un toque pendiente: también el «Deshacer» lleva el tipo de entrada, para restarlo de las cifras mientras no llega. */
type PendingOperation = BoxOfficeOperationInput;

interface UndoableTap {
  id: string;
  ticketId: string | null;
}

/** Identificador aleatorio de un toque o del móvil; sin `randomUUID` (página sin https en la red de casa), a mano. */
export function newId(): string {
  const crypto = globalThis.crypto;
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// En una ventana privada o con el almacenamiento bloqueado no se guarda nada: la cola vive en memoria mientras la página
// esté abierta.
function read<T>(key: string, fallback: T): T {
  try {
    const text = localStorage.getItem(key);
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown[] | string) {
  try {
    if (Array.isArray(value) && value.length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Sin almacenamiento: se sigue igual.
  }
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** El identificador de este navegador en las taquillas: el mismo para todas, para sus cifras y las de las otras puertas. */
export function boxOfficeDevice(): string {
  const saved = read<string | null>(DEVICE_KEY, null);
  if (typeof saved === 'string' && GUID.test(saved)) return saved;
  const id = newId();
  write(DEVICE_KEY, id);
  return id;
}

const pendingOf = (value: unknown): PendingOperation[] =>
  Array.isArray(value)
    ? value.filter((o): o is PendingOperation =>
        !!o && typeof o === 'object' && GUID.test((o as PendingOperation).id) && ['Enter', 'Undo'].includes((o as PendingOperation).kind))
    : [];

/** Por qué no se han guardado unos toques, en palabras de la puerta. */
function rejectedReason(codes: string[], byDoor: boolean): string {
  if (codes.includes('attendance.box_office_closed'))
    return byDoor ? 'la taquilla ya estaba cerrada. Si falta alguien, avisa al club.' : 'la taquilla ya estaba cerrada. Si falta alguien, corrígela a mano.';
  if (codes.includes('attendance.unknown_ticket')) return 'ese tipo de entrada ya no está en la taquilla (lo han quitado).';
  return 'no eran de la taquilla de este partido.';
}

/**
 * La taquilla en directo desde un móvil: cada toque se apunta al momento en pantalla y se manda en cuanto se puede, en
 * orden y con su identificador (un reintento no cuenta dos veces). Sin cobertura se quedan en la cola del navegador y
 * salen solos al volver; recargar la página no pierde nada. «Deshacer» quita el último toque de este móvil (si aún no
 * había salido, ni se manda). La huella se pregunta cada pocos segundos para ver lo que apuntan las otras puertas.
 */
export function useBoxOffice(target: BoxOfficeTarget) {
  const scope = target.kind === 'club' ? `club.${target.matchId}` : `door.${target.token.trim().toUpperCase()}`;
  const device = boxOfficeDevice();

  const server = shallowRef<BoxOfficeDto | null>(null);
  const queue = ref<PendingOperation[]>(pendingOf(read<unknown>(queueKey(scope), [])));
  const undoable = ref<UndoableTap[]>(read<UndoableTap[]>(undoKey(scope), []).filter((u) => u && GUID.test(u.id)));
  const loading = ref(true);
  /** No se puede ver la taquilla (enlace que ya no vale, sin licencia...): con su código. */
  const error = ref<string | null>(null);
  const errorCode = ref<string | null>(null);
  /** Abrir, cerrar o cambiar algo no ha salido. */
  const actionError = ref<string | null>(null);
  /** Toques que el servidor no ha guardado y por qué. */
  const notice = ref<string | null>(null);
  /** Los toques no salen porque la API los rechaza enteros (se quedan en la cola, no se pierden). */
  const sendError = ref<string | null>(null);
  const offline = ref(false);
  const sending = ref(false);
  /** El enlace ya no vale o el club no tiene licencia: no se pregunta ni se apunta más. */
  const fatal = ref(false);
  const busy = ref(false);

  let timer: ReturnType<typeof setTimeout> | null = null;
  let retry = 0;
  let generation = 0;
  let disposed = false;
  const inFlight = new Set<string>();

  watch(queue, (value) => write(queueKey(scope), value), { deep: true });
  watch(undoable, (value) => write(undoKey(scope), value), { deep: true });

  // Lo del servidor más lo que aún no ha llegado: así cada toque se ve al momento, con o sin cobertura.
  const box = computed<BoxOfficeDto | null>(() => {
    const base = server.value;
    if (!base || queue.value.length === 0) return base;
    const tickets = base.tickets.map((t) => ({ ...t }));
    let free = base.freeEntries;
    let freeMine = base.freeEntriesMine;
    for (const operation of queue.value) {
      const delta = operation.kind === 'Enter' ? 1 : -1;
      if (operation.ticketId === null) {
        free = Math.max(0, free + delta);
        freeMine = Math.max(0, freeMine + delta);
        continue;
      }
      const ticket = tickets.find((t) => t.id === operation.ticketId);
      if (!ticket) continue;
      ticket.count = Math.max(0, ticket.count + delta);
      ticket.mine = Math.max(0, ticket.mine + delta);
      ticket.amountCents = ticket.priceCents * ticket.count;
    }
    const sum = (pick: (t: (typeof tickets)[number]) => number) => tickets.reduce((total, t) => total + pick(t), 0);
    return {
      ...base,
      tickets,
      freeEntries: free,
      freeEntriesMine: freeMine,
      people: free + sum((t) => t.count),
      revenueCents: sum((t) => t.amountCents),
      peopleMine: freeMine + sum((t) => t.mine),
      revenueMineCents: sum((t) => t.priceCents * t.mine),
    };
  });

  // «Deshacer» solo ofrece toques de este móvil que siguen contando: los que una corrección a mano ya juntó en las cifras
  // (o los de un partido sin abrir) no se pueden deshacer y el botón no haría nada. Por cada tipo de entrada se quedan
  // los últimos tantos como lleve este móvil (con lo que aún está en la cola).
  watch(box, (snapshot) => {
    if (!snapshot) return;
    const left = new Map<string | null, number>(snapshot.tickets.map((t) => [t.id, t.mine]));
    left.set(null, snapshot.freeEntriesMine);
    const kept: UndoableTap[] = [];
    for (let i = undoable.value.length - 1; i >= 0; i--) {
      const tap = undoable.value[i];
      const count = left.get(tap.ticketId) ?? 0;
      if (count <= 0) continue;
      left.set(tap.ticketId, count - 1);
      kept.unshift(tap);
    }
    if (kept.length !== undoable.value.length) undoable.value = kept;
  });

  const pending = computed(() => queue.value.length);
  const lastTap = computed(() => undoable.value.at(-1) ?? null);
  const isOpen = computed(() => server.value?.status === 'Open');

  async function load(silent = false) {
    const started = generation;
    try {
      const data = await api.boxOffice.get(target, device, silent);
      // Un envío que acabó mientras tanto ya trae las cifras al día: esta lectura puede no tenerlo.
      if (started === generation && !sending.value) server.value = data;
      error.value = null;
      errorCode.value = null;
      fatal.value = false;
    } catch (e) {
      // Sin conexión con la taquilla ya a la vista, se sigue con lo último; un enlace que ya no vale o sin licencia se
      // dice siempre y se deja de preguntar.
      const status = e instanceof ApiError ? e.status : 0;
      if (status === 403 || status === 404) fatal.value = true;
      if (!server.value || fatal.value) {
        error.value = errorMessage(e);
        errorCode.value = e instanceof ApiError ? e.code : null;
      }
    } finally {
      loading.value = false;
    }
  }

  function schedule(delay: number) {
    if (disposed) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void flush(), delay);
  }

  /** Manda lo que haya en la cola (de 500 en 500) y espera a que llegue. */
  async function flush(): Promise<void> {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (disposed || sending.value || queue.value.length === 0) return;
    const batch = queue.value.slice(0, MAX_BATCH).map((o) => ({ ...o }));
    const keys = new Set(batch.map((o) => `${o.kind}:${o.id}`));
    batch.forEach((o) => inFlight.add(o.id));
    sending.value = true;
    try {
      const result = await api.boxOffice.entries(target, device, batch);
      generation++;
      queue.value = queue.value.filter((o) => !keys.has(`${o.kind}:${o.id}`));
      if (result.rejected.length) {
        const ids = new Set(result.rejected.map((r) => r.id));
        // Lo que no se ha guardado no se puede deshacer, y un «Deshacer» suyo que aún esperaba ya no hace falta.
        undoable.value = undoable.value.filter((u) => !ids.has(u.id));
        queue.value = queue.value.filter((o) => !(o.kind === 'Undo' && ids.has(o.id)));
        const count = result.rejected.length;
        notice.value = `${count === 1 ? 'Un toque no se ha guardado' : `${count} toques no se han guardado`}: ${rejectedReason(result.rejected.map((r) => r.code), result.boxOffice.byDoor)}`;
      }
      server.value = result.boxOffice;
      offline.value = false;
      sendError.value = null;
      retry = 0;
    } catch (e) {
      const failure = e instanceof ApiError ? e : null;
      if (!failure || failure.status === 0 || failure.status === 429 || failure.status >= 500 || failure.code === 'common.concurrent_change') {
        offline.value = !failure || failure.status === 0;
        schedule(RETRY_MS[Math.min(retry++, RETRY_MS.length - 1)]);
      } else {
        // Rechazados enteros (el enlace ya no vale, sin licencia...): se quedan en la cola por si se arregla.
        sendError.value = errorMessage(failure);
        if (failure.status === 403 || failure.status === 404) {
          fatal.value = true;
          error.value = sendError.value;
          errorCode.value = failure.code;
        }
      }
    } finally {
      batch.forEach((o) => inFlight.delete(o.id));
      sending.value = false;
    }
    if (queue.value.length && !offline.value && !sendError.value) schedule(0);
  }

  /** Una persona que entra, con su tipo de entrada o sin entrada (null). */
  function tap(ticketId: string | null) {
    if (!isOpen.value || fatal.value) return;
    const operation: PendingOperation = { id: newId(), kind: 'Enter', ticketId, at: new Date().toISOString() };
    queue.value.push(operation);
    undoable.value.push({ id: operation.id, ticketId });
    if (undoable.value.length > MAX_UNDO) undoable.value.splice(0, undoable.value.length - MAX_UNDO);
    notice.value = null;
    try {
      navigator.vibrate?.(15);
    } catch {
      // Sin vibración.
    }
    schedule(SEND_DELAY_MS);
  }

  /** Quita el último toque de este móvil: si aún no había salido, ni se manda. */
  function undo() {
    const last = undoable.value.pop();
    if (!last) return;
    const index = queue.value.findIndex((o) => o.kind === 'Enter' && o.id === last.id);
    if (index >= 0 && !inFlight.has(last.id)) {
      queue.value.splice(index, 1);
      return;
    }
    queue.value.push({ id: last.id, kind: 'Undo', ticketId: last.ticketId, at: new Date().toISOString() });
    schedule(SEND_DELAY_MS);
  }

  async function run(action: () => Promise<BoxOfficeDto>, reloadAfter = false) {
    busy.value = true;
    actionError.value = null;
    try {
      server.value = await action();
      generation++;
      if (reloadAfter) await load(true);
      return true;
    } catch (e) {
      actionError.value = errorMessage(e);
      return false;
    } finally {
      busy.value = false;
    }
  }

  /** Iniciar la recaudación (la cuenta del club, con los tipos y precios que traiga). */
  const open = (tickets: TicketTypeInput[] | null = null) => run(() => api.boxOffice.open(target, device, tickets));

  /** Cerrar la taquilla: primero sale lo que quede en la cola. */
  async function close() {
    await flush();
    return run(() => api.boxOffice.close(target, device));
  }

  // Lo que solo hace la cuenta del club. La respuesta no trae las cifras de este móvil: se vuelve a leer.
  const clubMatchId = target.kind === 'club' ? target.matchId : null;
  const setTickets = (tickets: TicketTypeInput[]) =>
    clubMatchId ? run(() => api.boxOffice.setTickets(clubMatchId, tickets), true) : Promise.resolve(false);
  const createDoorLink = () => (clubMatchId ? run(() => api.boxOffice.createDoorLink(clubMatchId), true) : Promise.resolve(false));
  const removeDoorLink = () => (clubMatchId ? run(() => api.boxOffice.removeDoorLink(clubMatchId), true) : Promise.resolve(false));

  // Mientras se ve la página: la huella cada pocos segundos (lo de las otras puertas, o que alguien la abra o la cierre)
  // y lo pendiente, por si la conexión volvió sin avisar.
  const watching = computed(() => !loading.value && !fatal.value);
  useLivePoll(async () => {
    if (!server.value) return load(true);
    if (queue.value.length) {
      if (!sending.value && !sendError.value) await flush();
      return;
    }
    if (sending.value) return;
    try {
      const { stamp } = await api.boxOffice.stamp(target);
      if (stamp !== server.value?.stamp) await load(true);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 403 || e.status === 404)) {
        fatal.value = true;
        error.value = errorMessage(e);
        errorCode.value = e.code;
      }
    }
  }, STAMP_EVERY_MS, watching);

  const onOnline = () => {
    retry = 0;
    void flush();
  };

  // Con la taquilla abierta la pantalla no se apaga sola (si el navegador lo permite).
  type Sentinel = { release: () => Promise<void>; addEventListener: (type: 'release', listener: () => void) => void };
  const wakeLock = (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<Sentinel> } }).wakeLock;
  let sentinel: Sentinel | null = null;
  async function keepAwake() {
    if (!wakeLock || sentinel || document.hidden || !isOpen.value || disposed) return;
    try {
      sentinel = await wakeLock.request('screen');
      sentinel.addEventListener('release', () => {
        sentinel = null;
      });
    } catch {
      sentinel = null;
    }
  }
  function letSleep() {
    void sentinel?.release().catch(() => undefined);
    sentinel = null;
  }
  watch(isOpen, (value) => (value ? void keepAwake() : letSleep()));
  const onVisibility = () => {
    if (!document.hidden) void keepAwake();
  };
  // Cerrar la página con toques sin mandar: se avisa (se mandarían al volver a abrirla en este móvil).
  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (queue.value.length === 0) return;
    event.preventDefault();
    event.returnValue = '';
  };

  window.addEventListener('online', onOnline);
  window.addEventListener('beforeunload', onBeforeUnload);
  document.addEventListener('visibilitychange', onVisibility);
  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true;
      if (timer) clearTimeout(timer);
      letSleep();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisibility);
    });
  }

  void load().then(() => {
    if (queue.value.length) void flush();
  });

  return {
    box,
    loading,
    error,
    errorCode,
    actionError,
    notice,
    sendError,
    offline,
    sending,
    pending,
    busy,
    lastTap,
    fatal,
    tap,
    undo,
    open,
    close,
    setTickets,
    createDoorLink,
    removeDoorLink,
    reload: () => load(),
    flush,
  };
}
