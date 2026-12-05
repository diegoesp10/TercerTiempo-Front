import { nextTick, watch } from 'vue';
import type { RouteLocationNormalizedLoaded, Router } from 'vue-router';
import { useAdminSessionStore } from './adminSession';
import { ACCOUNT_KEY, TOKEN_KEY, TOKEN_UNTIL_KEY, useAuthStore } from './auth';
import { useLoadingStore } from './loading';

/** Páginas que no se quedan abiertas sin la sesión con la que se veían: lo que pide sesión y lo interno de una plantilla. */
const isPrivate = (route: RouteLocationNormalizedLoaded) => !!(route.meta.requiresAuth || route.meta.internal);

/**
 * Una sola sesión por navegador: o la de una cuenta (club, técnico o jugador) o la del administrador, nunca las dos.
 * Quien entra apunta en localStorage qué sesión manda; las demás pestañas lo oyen (evento storage) y cierran la otra.
 */
const ACTIVE_KEY = 'tt.active-session';

type SessionKind = 'user' | 'admin';

export function markActiveSession(kind: SessionKind) {
  try {
    // La marca de tiempo hace que cada entrada sea un cambio y las otras pestañas reciban el evento.
    localStorage.setItem(ACTIVE_KEY, `${kind}:${Date.now()}`);
  } catch {
    /* sin almacenamiento no hay otras pestañas que avisar */
  }
}

function activeSession(): SessionKind | null {
  try {
    const value = localStorage.getItem(ACTIVE_KEY);
    return value?.startsWith('admin') ? 'admin' : value?.startsWith('user') ? 'user' : null;
  } catch {
    return null;
  }
}

export function installSessionSync(router: Router) {
  const auth = useAuthStore();
  const admin = useAdminSessionStore();

  // Si una pestaña arrastra las dos (de antes de este cambio), manda la última que entró; sin marca, la cuenta.
  if (admin.isActive && auth.isAuthenticated) {
    if (activeSession() === 'admin') auth.logout();
    else admin.end();
  }

  window.addEventListener('storage', (event) => {
    if (event.key === ACTIVE_KEY && event.newValue?.startsWith('user')) admin.end();
    if (event.key === null || event.key === TOKEN_KEY || event.key === TOKEN_UNTIL_KEY || event.key === ACCOUNT_KEY) auth.reloadFromStorage();
  });

  // La sesión termina sin «Salir» (caduca, la API deja de aceptarla o se cierra en otra pestaña) con una página privada
  // abierta: se va a «Entrar», que lo explica y vuelve aquí al entrar; en una pública se sigue como visitante. Hasta que
  // la página privada que se deja se desmonta, no pide nada sin token (http.ts). Si la sesión termina a mitad de una
  // navegación, se mira al acabar esta (el guard del router ya manda a «Entrar» lo que va a una página privada).
  let redirected = false;
  function settle(left?: RouteLocationNormalizedLoaded) {
    if (!auth.ending || useLoadingStore().navigating) return;
    const route = router.currentRoute.value;
    if (!auth.isAuthenticated && isPrivate(route)) {
      // Una sola vez: si no se ha podido salir (sin conexión, por ejemplo), la página se queda sin pedir nada hasta que se
      // vaya a otra.
      if (!redirected) {
        redirected = true;
        void router.push({ name: 'login', query: { redirect: route.fullPath } });
      }
      return;
    }
    // La página privada que se deja se desmonta cuando Vue pinta la ruta nueva, en el siguiente tick; la de destino se
    // monta después, al salir la anterior (App.vue, out-in).
    if (left && isPrivate(left)) void nextTick(() => auth.settled());
    else auth.settled();
  }
  // Síncrono: en una página pública se sigue como visitante en el momento, sin frenar lo que pida a continuación.
  watch(() => auth.ending, (ending) => {
    if (ending) settle();
    else redirected = false;
  }, { flush: 'sync' });
  router.afterEach((_to, from) => settle(from));
  router.onError(() => settle());

  // La del administrador, a su página.
  watch(() => admin.isActive, (active, wasActive) => {
    if (wasActive && !active && !auth.isAuthenticated && isPrivate(router.currentRoute.value)) void router.push({ name: 'jobs' });
  });
}
