import { computed, ref, shallowRef } from 'vue';
import { defineStore } from 'pinia';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import type { AlertKind, PushSettingsDto } from '@/types/api';
import { isStandalone, serviceWorkerRegistration } from '@/utils/serviceWorker';
import { useAuthStore } from './auth';

/**
 * Cómo están las notificaciones en este navegador:
 * - unsupported: el navegador no tiene notificaciones push.
 * - insecure: la web no se ha abierto con https (ni en el propio equipo).
 * - ios-install: iPhone o iPad con la web en Safari; solo llegan con la app en la pantalla de inicio.
 * - ios-old: en la pantalla de inicio, pero con un iOS anterior al 16.4.
 * - unavailable: el servidor no las manda (no tiene claves).
 * - denied: el permiso está bloqueado en el navegador.
 * - off / on: desactivadas o activadas en este navegador.
 */
export type PushStatus = 'unsupported' | 'insecure' | 'ios-install' | 'ios-old' | 'unavailable' | 'denied' | 'off' | 'on';

/**
 * Lo que se está haciendo al pulsar el interruptor, para enseñarlo mientras tanto:
 * - permission: esperando a que se acepte el aviso de permiso del navegador.
 * - connecting: el navegador se da de alta en su servicio de notificaciones (Chrome y Edge tardan unos segundos).
 * - saving: se apunta este dispositivo en la cuenta.
 * - disabling: se quitan de este dispositivo.
 */
export type PushStep = 'permission' | 'connecting' | 'saving' | 'disabling';

const hasWindow = typeof window !== 'undefined';
const isIos = hasWindow && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const supported = hasWindow && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
// Brave trae apagado el servicio de notificaciones: su fallo tiene un arreglo propio.
const isBrave = hasWindow && 'brave' in navigator;

// Lo más que se espera al servicio de notificaciones del navegador (lo normal, de 3 a 5 s), al propio navegador (su
// suscripción de ahora) y a la API al apuntar el dispositivo. Pasado eso se dice y se puede volver a intentar.
const SUBSCRIBE_WAIT_MS = 30_000;
const BROWSER_WAIT_MS = 10_000;
const SAVE_WAIT_MS = 30_000;
// El servicio de notificaciones a veces falla a la primera: un segundo intento pasado este rato.
const RETRY_AFTER_MS = 1_500;

const SLOW_BROWSER = 'El navegador está tardando demasiado en preparar las notificaciones. Comprueba la conexión y vuelve a intentarlo.';
const SLOW_SERVER = 'El servidor no ha contestado a tiempo. Vuelve a intentarlo dentro de un rato.';

class PushTimeout extends Error {}

/** La promesa, o un PushTimeout si tarda más de `ms`; si llega después, se le pasa a `late` lo que traiga. */
function withTimeout<T>(promise: Promise<T>, ms: number, message: string, late?: (value: T) => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let expired = false;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      expired = true;
      reject(new PushTimeout(message));
    }, ms);
  });
  const settled = promise.then((value) => {
    if (expired) late?.(value);
    return value;
  });
  return Promise.race([settled, timeout]).finally(() => clearTimeout(timer));
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

function keysOf(subscription: PushSubscription) {
  const keys = subscription.toJSON().keys ?? {};
  return { p256dh: keys.p256dh ?? '', auth: keys.auth ?? '' };
}

// La suscripción se hizo con la clave pública de ahora (si el servidor la cambia, las anteriores dejan de valer).
function sameKey(subscription: PushSubscription, publicKey: string): boolean {
  const current = subscription.options?.applicationServerKey;
  if (!current) return true;
  const a = new Uint8Array(current);
  const b = fromBase64Url(publicKey);
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

// Lo que falla en el navegador (permiso, servicio push) viene en inglés: se dice en castellano.
function pushError(error: unknown): string {
  if (error instanceof PushTimeout) return error.message;
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError')
      return 'El navegador no ha dejado activar las notificaciones. Revisa el permiso de Atilen en los ajustes del sitio.';
    return isBrave
      ? 'Brave trae apagado su servicio de notificaciones. Actívalo en sus ajustes de privacidad («servicios de Google para la mensajería push»), reinicia el navegador y vuelve a intentarlo.'
      : 'El servicio de notificaciones del navegador no ha respondido. Vuelve a intentarlo dentro de un rato; si sigue igual, prueba con otro navegador.';
  }
  return errorMessage(error);
}

// Nombre del dispositivo en la lista de la cuenta: navegador y sistema, nada que identifique a la persona.
function deviceLabel(): string {
  const ua = navigator.userAgent;
  const browser = /Edg(e|A|iOS)?\//.test(ua) ? 'Edge'
    : /OPR\//.test(ua) ? 'Opera'
      : /SamsungBrowser\//.test(ua) ? 'Samsung Internet'
        : /Firefox\/|FxiOS\//.test(ua) ? 'Firefox'
          : /Chrome\/|CriOS\//.test(ua) ? 'Chrome'
            : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  const os = /iPhone/.test(ua) ? 'iPhone'
    : /iPad/.test(ua) || isIos ? 'iPad'
      : /Android/.test(ua) ? 'Android'
        : /Windows/.test(ua) ? 'Windows'
          : /Mac OS X|Macintosh/.test(ua) ? 'Mac'
            : /Linux|CrOS/.test(ua) ? 'Linux' : null;
  const name = os ? `${browser} en ${os}` : browser;
  return isStandalone() ? `${name} (app)` : name;
}

/**
 * Notificaciones push de los avisos de la campanita en este navegador y los ajustes de la cuenta (qué tipos y qué
 * dispositivos). Un navegador recibe las de una sola cuenta: la última que las activa. Al salir se desactivan (pwa.ts).
 */
export const usePushStore = defineStore('push', () => {
  const auth = useAuthStore();
  const settings = shallowRef<PushSettingsDto | null>(null);
  const subscription = shallowRef<PushSubscription | null>(null);
  const permission = ref<NotificationPermission>(supported ? Notification.permission : 'default');
  /** El dispositivo de la lista que es este navegador. */
  const deviceId = ref<string | null>(null);
  const loading = ref(false);
  const busy = ref(false);
  /** Qué se está haciendo al activarlas o desactivarlas (null cuando no se está haciendo nada). */
  const step = ref<PushStep | null>(null);
  const error = ref<string | null>(null);
  let syncedSession: string | null = null;

  const status = computed<PushStatus>(() => {
    if (hasWindow && !window.isSecureContext) return 'insecure';
    if (isIos && !isStandalone()) return 'ios-install';
    if (!supported) return isIos ? 'ios-old' : 'unsupported';
    if (settings.value && !settings.value.available) return 'unavailable';
    if (permission.value === 'denied') return 'denied';
    return subscription.value ? 'on' : 'off';
  });

  async function currentSubscription(): Promise<PushSubscription | null> {
    if (!supported) return null;
    const registration = await serviceWorkerRegistration();
    return registration ? await withTimeout(registration.pushManager.getSubscription(), BROWSER_WAIT_MS, SLOW_BROWSER) : null;
  }

  function forget() {
    subscription.value = null;
    deviceId.value = null;
  }

  /**
   * Da de alta este navegador en su servicio de notificaciones, con un segundo intento si falla a la primera. Si contesta
   * cuando ya se ha dejado de esperar, esa suscripción no la tiene el servidor: se quita (salvo que sea la que está en uso).
   */
  async function subscribeHere(registration: ServiceWorkerRegistration, publicKey: string): Promise<PushSubscription> {
    const options = { userVisibleOnly: true, applicationServerKey: fromBase64Url(publicKey) };
    const late = (stale: PushSubscription) => {
      if (stale.endpoint !== subscription.value?.endpoint) void stale.unsubscribe().catch(() => false);
    };
    const attempt = async (round: number) => {
      try {
        return await withTimeout(registration.pushManager.subscribe(options), SUBSCRIBE_WAIT_MS, SLOW_BROWSER, late);
      } catch (e) {
        // Lo que dice el navegador (en inglés) queda en la consola por si hay que mirarlo; en pantalla, en castellano.
        if (e instanceof DOMException) console.warn(`Notificaciones: el servicio del navegador ha fallado (intento ${round}).`, e.name, e.message);
        throw e;
      }
    };
    try {
      return await attempt(1);
    } catch (e) {
      // Sin permiso o tras esperarlo entero no se repite: solo los fallos del propio servicio, que suelen ser pasajeros.
      if (!(e instanceof DOMException) || e.name === 'NotAllowedError') throw e;
      await wait(RETRY_AFTER_MS);
      const leftover = await withTimeout(registration.pushManager.getSubscription(), BROWSER_WAIT_MS, SLOW_BROWSER).catch(() => null);
      if (leftover) await withTimeout(leftover.unsubscribe(), BROWSER_WAIT_MS, SLOW_BROWSER).catch(() => false);
      return await attempt(2);
    }
  }

  /** Los ajustes de la cuenta y si este navegador está suscrito (al abrir los ajustes). */
  async function load() {
    if (!auth.isAuthenticated) return;
    loading.value = true;
    error.value = null;
    try {
      if (supported) permission.value = Notification.permission;
      const [server, current] = await Promise.all([api.push.settings(), currentSubscription()]);
      settings.value = server;
      subscription.value = current;
      if (current && !deviceId.value) {
        const check = await api.push.check({ endpoint: current.endpoint, auth: keysOf(current).auth }).catch(() => null);
        if (check?.state === 'Mine') deviceId.value = check.deviceId;
        // Suscrito aquí pero no en la cuenta (se cortó al apuntarlo, o el servidor ya la ha quitado): no llegaría nada, así
        // que se quita y sale como desactivadas. Sin respuesta de la API, se deja como está.
        else if (check) {
          forget();
          await withTimeout(current.unsubscribe(), BROWSER_WAIT_MS, SLOW_BROWSER).catch(() => false);
        }
      }
    } catch (e) {
      error.value = pushError(e);
    } finally {
      loading.value = false;
    }
  }

  /**
   * «Activar»: pide el permiso al navegador (tiene que ser lo primero tras el toque: Safari no lo pide de otra forma),
   * suscribe este navegador con la clave pública del servidor y lo apunta en la cuenta. Cada paso dice en `step` lo que
   * se está haciendo y ninguno espera sin límite: si el navegador o la API no contestan, se dice y se puede reintentar.
   */
  async function enable() {
    const publicKey = settings.value?.available ? settings.value.publicKey : null;
    if (!supported || !publicKey || busy.value) return;
    error.value = null;
    busy.value = true;
    // Con el permiso ya dado, el navegador no pregunta: se pasa directamente a conectar.
    step.value = Notification.permission === 'granted' ? 'connecting' : 'permission';
    try {
      permission.value = await Notification.requestPermission();
      if (permission.value !== 'granted') return;
      step.value = 'connecting';
      const registration = await serviceWorkerRegistration();
      if (!registration) throw new Error('El navegador no ha dejado instalar lo que recibe las notificaciones. Recarga la página y vuelve a intentarlo.');
      let current = await withTimeout(registration.pushManager.getSubscription(), BROWSER_WAIT_MS, SLOW_BROWSER);
      if (current && !sameKey(current, publicKey)) {
        await withTimeout(current.unsubscribe(), BROWSER_WAIT_MS, SLOW_BROWSER);
        current = null;
      }
      current ??= await subscribeHere(registration, publicKey);
      step.value = 'saving';
      const keys = keysOf(current);
      settings.value = await withTimeout(
        api.push.subscribe({ endpoint: current.endpoint, p256dh: keys.p256dh, auth: keys.auth, label: deviceLabel() }),
        SAVE_WAIT_MS,
        SLOW_SERVER,
      );
      subscription.value = current;
      const check = await api.push.check({ endpoint: current.endpoint, auth: keys.auth }).catch(() => null);
      deviceId.value = check?.state === 'Mine' ? check.deviceId : null;
    } catch (e) {
      error.value = pushError(e);
    } finally {
      busy.value = false;
      step.value = null;
    }
  }

  /** Quita la suscripción de este navegador, aquí y en el servidor (sin sesión: vale también al salir). */
  async function unsubscribeHere() {
    const current = subscription.value ?? (await currentSubscription().catch(() => null));
    forget();
    if (!current) return;
    const { auth: secret } = keysOf(current);
    await withTimeout(current.unsubscribe(), BROWSER_WAIT_MS, SLOW_BROWSER).catch(() => false);
    await api.push.unsubscribe({ endpoint: current.endpoint, auth: secret }).catch(() => undefined);
  }

  async function disable() {
    if (busy.value) return;
    error.value = null;
    busy.value = true;
    step.value = 'disabling';
    try {
      await unsubscribeHere();
      if (auth.isAuthenticated) settings.value = await api.push.settings();
    } catch (e) {
      error.value = pushError(e);
    } finally {
      busy.value = false;
      step.value = null;
    }
  }

  /** Activa o silencia un tipo de aviso en todos los dispositivos de la cuenta; en la campanita sigue llegando. */
  async function setKind(kind: AlertKind, enabled: boolean) {
    const previous = settings.value;
    if (!previous) return;
    error.value = null;
    settings.value = { ...previous, kinds: previous.kinds.map((k) => (k.kind === kind ? { ...k, enabled } : k)) };
    try {
      settings.value = await api.push.setKind(kind, enabled);
    } catch (e) {
      settings.value = previous;
      error.value = pushError(e);
    }
  }

  async function removeDevice(id: string) {
    error.value = null;
    try {
      settings.value = await api.push.removeDevice(id);
      // Si era este navegador, su suscripción ya no sirve: se quita también aquí.
      if (id === deviceId.value) {
        const current = subscription.value;
        forget();
        await current?.unsubscribe().catch(() => false);
      }
    } catch (e) {
      error.value = pushError(e);
    }
  }

  /** Manda una notificación de prueba a este navegador: false si no ha llegado. */
  async function sendTest(): Promise<boolean> {
    const current = subscription.value;
    if (!current) return false;
    error.value = null;
    busy.value = true;
    try {
      const result = await api.push.test(current.endpoint);
      if (result.removed) {
        // El servicio push dice que esta suscripción ya no existe: se quita y hay que volver a activarlas.
        forget();
        await current.unsubscribe().catch(() => false);
        settings.value = await api.push.settings();
      }
      return result.delivered;
    } catch (e) {
      error.value = pushError(e);
      return false;
    } finally {
      busy.value = false;
    }
  }

  /**
   * Al entrar con una cuenta: si este navegador recibía las de otra cuenta (o el servidor ya no tiene su suscripción), se
   * desactivan aquí y la cuenta nueva decide si las quiere. Si el servidor ha cambiado de clave, se suscribe de nuevo.
   */
  async function sync() {
    const session = auth.sessionKey;
    if (!supported || !session || session === syncedSession) return;
    syncedSession = session;
    await auth.sessionChecked();
    if (!auth.isAuthenticated) return;
    try {
      const current = await currentSubscription();
      subscription.value = current;
      if (!current) return;
      const keys = keysOf(current);
      const check = await api.push.check({ endpoint: current.endpoint, auth: keys.auth });
      if (check.state !== 'Mine') {
        forget();
        await current.unsubscribe().catch(() => false);
        return;
      }
      deviceId.value = check.deviceId;
      const config = await api.push.config();
      if (!config.available || !config.publicKey || sameKey(current, config.publicKey) || Notification.permission !== 'granted') return;
      const registration = await serviceWorkerRegistration();
      if (!registration) return;
      await withTimeout(current.unsubscribe(), BROWSER_WAIT_MS, SLOW_BROWSER);
      const fresh = await subscribeHere(registration, config.publicKey);
      const freshKeys = keysOf(fresh);
      await api.push.renew({ oldEndpoint: current.endpoint, oldAuth: keys.auth, endpoint: fresh.endpoint, p256dh: freshKeys.p256dh, auth: freshKeys.auth });
      subscription.value = fresh;
    } catch {
      // Sin conexión o con la API caída: se comprueba la próxima vez que se entre.
      syncedSession = null;
    }
  }

  /** «Salir»: este navegador deja de recibir las notificaciones de la cuenta. */
  async function release() {
    syncedSession = null;
    settings.value = null;
    await unsubscribeHere().catch(() => undefined);
  }

  return {
    settings,
    subscription,
    permission,
    deviceId,
    loading,
    busy,
    step,
    error,
    status,
    isIos,
    load,
    enable,
    disable,
    setKind,
    removeDevice,
    sendTest,
    sync,
    release,
  };
});
