import { computed, ref, shallowRef } from 'vue';
import { apiBaseUrl } from '@/api/http';

const SCRIPT = '/sw.js';
// Si el service worker no llega a estar activo (bloqueado por el navegador, sin espacio...), no se espera más que esto.
const READY_WAIT_MS = 10_000;

let registration: Promise<ServiceWorkerRegistration | null> | null = null;

/**
 * El service worker de la web (public/sw.js): la página sin conexión y las notificaciones push. Se registra una vez y se
 * espera a que esté activo; null si el navegador no tiene service workers o no ha querido registrarlo.
 */
export function serviceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return Promise.resolve(null);
  registration ??= register();
  return registration;
}

async function register(): Promise<ServiceWorkerRegistration | null> {
  try {
    // Cuando el navegador cambia la suscripción por su cuenta, el service worker pide a la API la clave pública y le
    // manda la nueva. Si la API está en otro sitio (en desarrollo), se lo dice su propia dirección.
    const apiOrigin = apiBaseUrl ? new URL(apiBaseUrl, location.href).origin : location.origin;
    const script = apiOrigin === location.origin ? SCRIPT : `${SCRIPT}?api=${encodeURIComponent(apiBaseUrl)}`;
    await navigator.serviceWorker.register(script, { scope: '/', updateViaCache: 'none' });
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), READY_WAIT_MS)),
    ]);
  } catch {
    return null;
  }
}

// El aviso de «Instalar» que da el navegador (Chrome, Edge, Android) cuando la web se puede instalar como app; se guarda
// para lanzarlo desde un botón propio en vez de dejar que salga solo.
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const installPrompt = shallowRef<InstallPromptEvent | null>(null);
/** La web ya está instalada en este dispositivo (o se acaba de instalar). */
export const appInstalled = ref(false);

/** El navegador deja instalar la web como app ahora mismo (solo Chrome, Edge y Android lo dicen así). */
export const installAvailable = computed(() => installPrompt.value !== null);

export function listenForInstall() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt.value = event as InstallPromptEvent;
  });
  window.addEventListener('appinstalled', () => {
    installPrompt.value = null;
    appInstalled.value = true;
  });
}

/** Lanza el aviso de instalar del navegador: true si se ha instalado. */
export async function installApp(): Promise<boolean> {
  const prompt = installPrompt.value;
  if (!prompt) return false;
  installPrompt.value = null;
  await prompt.prompt();
  const { outcome } = await prompt.userChoice;
  if (outcome === 'accepted') appInstalled.value = true;
  return outcome === 'accepted';
}

/** Abierta como app (desde la pantalla de inicio o el escritorio), no en una pestaña del navegador. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
