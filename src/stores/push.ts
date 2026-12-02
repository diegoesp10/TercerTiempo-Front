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

const hasWindow = typeof window !== 'undefined';
const isIos = hasWindow && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const supported = hasWindow && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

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
  if (error instanceof DOMException) {
    return error.name === 'NotAllowedError'
      ? 'El navegador no ha dejado activar las notificaciones. Revisa el permiso de Tercer Tiempo en los ajustes del sitio.'
      : 'El servicio de notificaciones del navegador no responde. Vuelve a intentarlo dentro de un rato.';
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
    return registration ? await registration.pushManager.getSubscription() : null;
  }

  function forget() {
    subscription.value = null;
    deviceId.value = null;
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
      }
    } catch (e) {
      error.value = pushError(e);
    } finally {
      loading.value = false;
    }
  }

  /**
   * «Activar»: pide el permiso al navegador (tiene que ser lo primero tras el toque: Safari no lo pide de otra forma),
   * suscribe este navegador con la clave pública del servidor y lo apunta en la cuenta.
   */
  async function enable() {
    const publicKey = settings.value?.available ? settings.value.publicKey : null;
    if (!supported || !publicKey) return;
    error.value = null;
    busy.value = true;
    try {
      permission.value = await Notification.requestPermission();
      if (permission.value !== 'granted') return;
      const registration = await serviceWorkerRegistration();
      if (!registration) throw new Error('El navegador no ha dejado instalar lo que recibe las notificaciones. Recarga la página y vuelve a intentarlo.');
      let current = await registration.pushManager.getSubscription();
      if (current && !sameKey(current, publicKey)) {
        await current.unsubscribe();
        current = null;
      }
      current ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromBase64Url(publicKey) });
      const keys = keysOf(current);
      settings.value = await api.push.subscribe({ endpoint: current.endpoint, p256dh: keys.p256dh, auth: keys.auth, label: deviceLabel() });
      subscription.value = current;
      const check = await api.push.check({ endpoint: current.endpoint, auth: keys.auth }).catch(() => null);
      deviceId.value = check?.state === 'Mine' ? check.deviceId : null;
    } catch (e) {
      error.value = pushError(e);
    } finally {
      busy.value = false;
    }
  }

  /** Quita la suscripción de este navegador, aquí y en el servidor (sin sesión: vale también al salir). */
  async function unsubscribeHere() {
    const current = subscription.value ?? (await currentSubscription().catch(() => null));
    forget();
    if (!current) return;
    const { auth: secret } = keysOf(current);
    await current.unsubscribe().catch(() => false);
    await api.push.unsubscribe({ endpoint: current.endpoint, auth: secret }).catch(() => undefined);
  }

  async function disable() {
    error.value = null;
    busy.value = true;
    try {
      await unsubscribeHere();
      if (auth.isAuthenticated) settings.value = await api.push.settings();
    } catch (e) {
      error.value = pushError(e);
    } finally {
      busy.value = false;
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
      await current.unsubscribe();
      const fresh = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromBase64Url(config.publicKey) });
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
