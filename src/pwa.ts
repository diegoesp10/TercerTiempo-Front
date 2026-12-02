import type { Pinia } from 'pinia';
import { watch } from 'vue';
import type { Router } from 'vue-router';
import { useAlertsStore } from '@/stores/alerts';
import { useAuthStore } from '@/stores/auth';
import { usePushStore } from '@/stores/push';
import { listenForInstall, serviceWorkerRegistration } from '@/utils/serviceWorker';

const ALERT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * La web como app instalable (public/manifest.webmanifest y public/sw.js). Registra el service worker cuando la página
 * ya ha cargado, abre lo que se toca en una notificación sin recargar la app y marca ese aviso como leído. Al entrar con
 * una cuenta se comprueba de quién es la suscripción de este navegador y al salir se desactiva.
 */
export function installPwa(router: Router, pinia: Pinia) {
  listenForInstall();
  if (!('serviceWorker' in navigator)) return;

  if (document.readyState === 'complete') void serviceWorkerRegistration();
  else window.addEventListener('load', () => void serviceWorkerRegistration(), { once: true });

  // Una notificación tocada con la app abierta: el service worker pide abrir su página aquí, sin recargar (lo que se
  // estuviera escribiendo no se pierde). Solo rutas de la propia web.
  navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
    const data = event.data as { type?: unknown; path?: unknown } | null;
    if (data?.type !== 'tt-open' || typeof data.path !== 'string' || !data.path.startsWith('/') || data.path.startsWith('//')) return;
    event.ports[0]?.postMessage('ok');
    void router.push(data.path).catch(() => undefined);
  });
  navigator.serviceWorker.startMessages();

  // El aviso de una notificación (?aviso=): se marca como leído y se quita de la dirección.
  router.afterEach((to) => {
    const alertId = typeof to.query.aviso === 'string' ? to.query.aviso : null;
    if (!alertId) return;
    const { aviso: _aviso, ...query } = to.query;
    void router.replace({ path: to.path, query, hash: to.hash }).catch(() => undefined);
    if (useAuthStore(pinia).isAuthenticated && ALERT_ID.test(alertId)) void useAlertsStore(pinia).markRead(alertId).catch(() => undefined);
  });

  const auth = useAuthStore(pinia);
  const push = usePushStore(pinia);
  watch(() => auth.sessionKey, (session) => {
    if (session) void push.sync();
  }, { immediate: true });
  // «Salir» (también al entrar como administrador): este navegador deja de recibir las notificaciones de la cuenta.
  auth.$onAction(({ name }) => {
    if (name === 'logout') void push.release();
  });
}
