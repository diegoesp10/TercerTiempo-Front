import { createRouter, createWebHistory, type RouteParamsGeneric } from 'vue-router';
import { squadAgendaLocation } from '@/router/squadAgenda';
import { useAdminSessionStore } from '@/stores/adminSession';
import { useAuthStore } from '@/stores/auth';
import { useLoadingStore } from '@/stores/loading';

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean;
    /**
     * Lo interno de una plantilla: se ve sin sesión si es pública, pero con ella enseña y pide lo de su gente. Si la sesión
     * termina sin «Salir» (caducada, rechazada o cerrada en otra pestaña), se va a «Entrar», como en lo que pide sesión.
     */
    internal?: boolean;
    /** Hace algo con la cuenta propia (club, técnico o jugador): el administrador, que solo mira, no entra. */
    profileOnly?: boolean;
    guestOnly?: boolean;
    /** Página principal (sin botón «Volver»). */
    root?: boolean;
    /** Página de error (sin botón «Volver»; tiene los suyos). */
    error?: boolean;
  }
}

// La página anterior sale sin animación, en un fotograma (style.css): el scroll se mueve cuando ya no se ve.
const PAGE_LEAVE_MS = 32;
// «Volver»: lo más que se espera a que la página sea tan alta como para llegar a donde estaba (los datos, las imágenes).
const SCROLL_WAIT_MS = 2_000;

/** Llama a `done` cuando la página llega a `top` (o se acaba la espera): antes, el navegador no puede bajar hasta ahí. */
function whenReachable(top: number, done: () => void) {
  const deadline = performance.now() + SCROLL_WAIT_MS;
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    const reachable = document.documentElement.scrollHeight - window.innerHeight >= top - 1;
    if (reachable || performance.now() >= deadline) return done();
    // Cada fotograma y, por si la pestaña está en segundo plano (sin fotogramas), también con un temporizador.
    frame = requestAnimationFrame(check);
    timer = setTimeout(check, 100);
  };
  check();
}

const router = createRouter({
  history: createWebHistory(),
  // Página nueva: arriba del todo. «Volver»: donde estaba. Mismo path (filtros en la query) o cambio de pestaña dentro
  // de la plantilla: no se mueve.
  scrollBehavior(to, from, savedPosition) {
    if (to.path === from.path) return false;
    // Detrás de # va el token del enlace del correo, no una sección de la página.
    if (to.name === 'reset-password') return { top: 0 };
    if (to.hash) return { el: to.hash, top: 80 };
    const sameLayout = to.matched.length > 1 && to.matched[0] === from.matched[0] && to.params.squadId === from.params.squadId;
    if (sameLayout && !savedPosition) return false;
    const target = savedPosition ?? { top: 0 };
    return new Promise((resolve) =>
      setTimeout(() => whenReachable(target.top ?? 0, () => resolve({ ...target, behavior: 'instant' })), PAGE_LEAVE_MS));
  },
  routes: [
    { path: '/', name: 'home', component: () => import('@/views/HomeView.vue'), meta: { root: true } },
    { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { guestOnly: true, root: true } },
    { path: '/registro', name: 'register', component: () => import('@/views/RegisterView.vue'), meta: { guestOnly: true, root: true } },
    // Sin guestOnly: con la sesión abierta también se puede pedir el enlace (quien no recuerda la actual, desde los ajustes) y
    // el enlace del correo vale aunque en este navegador haya otra cuenta dentro.
    { path: '/recuperar-contrasena', name: 'forgot-password', component: () => import('@/views/ForgotPasswordView.vue'), meta: { root: true } },
    { path: '/contrasena-nueva', name: 'reset-password', component: () => import('@/views/ResetPasswordView.vue'), meta: { root: true } },
    // El enlace del correo del alta: verifica la cuenta sin sesión (se abre desde el programa de correo, en cualquier navegador).
    { path: '/verificar-cuenta', name: 'verify-account', component: () => import('@/views/VerifyAccountView.vue'), meta: { root: true } },
    { path: '/invitacion/:code?', name: 'join', component: () => import('@/views/JoinView.vue'), props: true, meta: { requiresAuth: true, profileOnly: true } },
    { path: '/codigo-acceso', name: 'redeem', component: () => import('@/views/coach/RedeemView.vue'), meta: { requiresAuth: true, profileOnly: true } },
    { path: '/tecnicos/:coachId', name: 'coach', component: () => import('@/views/coach/CoachProfileView.vue'), props: true, meta: { requiresAuth: true } },
    { path: '/licencias', alias: '/precios', name: 'licenses', component: () => import('@/views/club/LicensePlansView.vue'), meta: { root: true } },
    // El pago es un código de la pasarela (cs_…), no un GUID: el parámetro no acaba en «Id» para que no lo tome por uno.
    { path: '/pago/:session', name: 'license-checkout', component: () => import('@/views/club/LicenseCheckoutView.vue'), props: (route) => ({ sessionId: String(route.params.session) }), meta: { requiresAuth: true, profileOnly: true } },
    { path: '/ajustes', name: 'settings', component: () => import('@/views/SettingsView.vue') },
    // «Mi perfil» del jugador (foto, quién ve su perfil, ajustes y su plantilla); el técnico tiene el suyo en /tecnicos.
    { path: '/mi-perfil', name: 'my-profile', component: () => import('@/views/player/MyProfileView.vue'), meta: { requiresAuth: true, profileOnly: true, root: true } },
    // Página oculta del administrador (sin enlace en el menú; pide su propio usuario y contraseña).
    { path: '/jobs', alias: '/cargatrabajo', name: 'jobs', component: () => import('@/views/admin/JobsView.vue'), meta: { root: true } },
    { path: '/equipos', name: 'teams', component: () => import('@/views/TeamsView.vue'), meta: { root: true } },
    { path: '/equipos/:teamId/jugadores/:entryId', name: 'player-card', component: () => import('@/views/PlayerCardView.vue'), props: true, meta: { requiresAuth: true } },
    { path: '/equipos/:teamId', name: 'team', component: () => import('@/views/TeamDetailView.vue'), props: true },
    {
      path: '/plantillas/:squadId',
      component: () => import('@/views/squad/SquadLayoutView.vue'),
      props: true,
      meta: { internal: true },
      children: [
        { path: '', name: 'squad', component: () => import('@/views/squad/SquadPlayersView.vue') },
        { path: 'partidos', name: 'squad-matches', component: () => import('@/views/squad/SquadMatchesView.vue') },
        { path: 'estadisticas', name: 'squad-stats', component: () => import('@/views/squad/SquadStatsView.vue') },
        { path: 'comparador', name: 'squad-compare', component: () => import('@/views/squad/SquadCompareView.vue') },
        // La convocatoria es una pestaña de la página del partido; esta dirección sigue valiendo para los avisos ya enviados.
        {
          path: 'convocatorias/:matchId',
          name: 'squad-callup',
          redirect: (to) => ({ name: 'sheet', params: to.params, query: { ...to.query, tab: 'convocatoria' } }),
        },
        {
          path: 'jugadores/:squadPlayerId',
          name: 'squad-player',
          component: () => import('@/views/squad/SquadPlayerProfileView.vue'),
          props: true,
        },
        // El jugador frente a los de su puesto en toda la liga.
        {
          path: 'jugadores/:squadPlayerId/liga',
          name: 'squad-player-league',
          component: () => import('@/views/squad/SquadPlayerLeagueView.vue'),
          props: true,
        },
      ],
    },
    // La agenda de la plantilla ya no es una pestaña suya: está en la agenda de cada cuenta (01-12-2026). Su dirección (y
    // la de antes, «entrenamientos») sigue valiendo para los avisos ya enviados y lleva a la agenda de quien entra, con
    // esa plantilla elegida y, con `?sesion=`, ese entrenamiento abierto. El administrador, que no tiene agenda propia, la
    // consulta aquí (el botón «Agenda» de la cabecera de la plantilla); cualquier otro, a la plantilla.
    {
      path: '/plantillas/:squadId/agenda',
      alias: '/plantillas/:squadId/entrenamientos',
      name: 'squad-trainings',
      component: () => import('@/views/squad/SquadAgendaView.vue'),
      props: true,
      meta: { internal: true },
      beforeEnter: (to) => {
        const squadId = String(to.params.squadId);
        const target = squadAgendaLocation(squadId, typeof to.query.sesion === 'string' ? to.query.sesion : null);
        if (target) return { ...target, replace: true };
        if (useAdminSessionStore().isActive && !useAuthStore().isAuthenticated) return true;
        return { name: 'squad', params: { squadId }, replace: true };
      },
    },
    {
      path: '/plantillas/:squadId/partidos/:matchId',
      name: 'sheet',
      component: () => import('@/views/squad/MatchSheetView.vue'),
      props: true,
      meta: { internal: true },
    },
    { path: '/partidos/:matchId', name: 'match', component: () => import('@/views/MatchDetailView.vue'), props: true },
    { path: '/arbitros', name: 'referees', component: () => import('@/views/referees/RefereesView.vue'), meta: { root: true } },
    { path: '/arbitros/:refereeId', name: 'referee', component: () => import('@/views/referees/RefereeView.vue'), props: true },
    { path: '/buscar', name: 'search', component: () => import('@/views/SearchView.vue'), meta: { requiresAuth: true, root: true } },
    { path: '/liga', name: 'league', component: () => import('@/views/LeagueView.vue'), meta: { root: true } },
    // Pases por partido: canjear un código (o el enlace /pase/CÓDIGO), los pases propios y, para el club, solicitudes, precios y ventas.
    { path: '/pase/:code?', name: 'pass', component: () => import('@/views/passes/PassRedeemView.vue'), props: true, meta: { requiresAuth: true, profileOnly: true } },
    // La agenda del jugador: la de su plantilla, con el calendario («Lo próximo» incluido) y sus convocatorias de partido
    // en pestañas. «Mis convocatorias» tenía su propia entrada en la cabecera hasta el 05-12-2026: su dirección (la de
    // los avisos de antes) sigue valiendo.
    {
      path: '/mi-agenda',
      component: () => import('@/views/player/PlayerAgendaLayoutView.vue'),
      meta: { requiresAuth: true, profileOnly: true, root: true },
      children: [
        { path: '', name: 'player-agenda', component: () => import('@/views/player/PlayerAgendaView.vue') },
        { path: 'convocatorias', name: 'my-callups', component: () => import('@/views/player/MyCallUpsView.vue') },
      ],
    },
    { path: '/mis-convocatorias', redirect: { name: 'my-callups' } },
    { path: '/mis-pases', name: 'my-passes', component: () => import('@/views/passes/MyPassesView.vue'), meta: { requiresAuth: true, profileOnly: true, root: true } },
    // Herramientas propias del jugador y del técnico, con club o sin él. El jugador tiene su seguimiento (y, con plantilla,
    // la agenda de esta, arriba); el técnico, su Agenda: el calendario (sus sesiones y, con plantilla, sus partidos y
    // entrenamientos), con plantilla la asistencia, su biblioteca y su seguimiento.
    { path: '/seguimiento', name: 'follows', component: () => import('@/views/personal/FollowsView.vue'), meta: { requiresAuth: true, profileOnly: true, root: true } },
    {
      path: '/agenda',
      component: () => import('@/views/personal/AgendaLayoutView.vue'),
      meta: { requiresAuth: true, profileOnly: true, root: true },
      children: [
        { path: '', name: 'agenda', component: () => import('@/views/personal/AgendaView.vue') },
        // La asistencia a los entrenamientos de sus plantillas, en su pestaña (05-12-2026; antes, debajo del calendario).
        { path: 'asistencia', name: 'agenda-attendance', component: () => import('@/views/personal/AgendaAttendanceView.vue') },
        { path: 'biblioteca', name: 'my-library', component: () => import('@/views/personal/MyLibraryView.vue') },
        { path: 'seguimiento', name: 'agenda-follows', component: () => import('@/views/personal/FollowsView.vue'), props: { embedded: true } },
      ],
    },
    // Las direcciones de antes de la Agenda (30-11-2026) siguen valiendo.
    { path: '/planificacion', redirect: { name: 'agenda' } },
    { path: '/biblioteca', redirect: { name: 'my-library' } },
    { path: '/club/pases', name: 'club-passes', component: () => import('@/views/club/ClubPassesView.vue'), meta: { requiresAuth: true, profileOnly: true, root: true } },
    { path: '/club/taquilla', name: 'club-attendance', component: () => import('@/views/club/ClubAttendanceView.vue'), meta: { requiresAuth: true, profileOnly: true, root: true } },
    { path: '/club/taquilla/:matchId', name: 'club-box-office', component: () => import('@/views/club/ClubBoxOfficeView.vue'), props: true, meta: { requiresAuth: true, profileOnly: true } },
    // El enlace de la puerta: sin cuenta, solo la taquilla de ese partido.
    { path: '/taquilla/:token', name: 'box-office-door', component: () => import('@/views/attendance/DoorBoxOfficeView.vue'), props: true, meta: { root: true } },
    { path: '/club/espacio', name: 'club-storage', component: () => import('@/views/club/ClubStorageView.vue'), meta: { requiresAuth: true, profileOnly: true } },
    { path: '/club/agenda', name: 'club-agenda', component: () => import('@/views/club/ClubAgendaView.vue'), meta: { requiresAuth: true, profileOnly: true, root: true } },
    { path: '/privacidad', name: 'privacy', component: () => import('@/views/legal/PrivacyView.vue') },
    { path: '/condiciones', name: 'terms', component: () => import('@/views/legal/TermsView.vue') },
    { path: '/cookies', name: 'cookies', component: () => import('@/views/legal/CookiesView.vue') },
    { path: '/error/servidor', name: 'server-error', component: () => import('@/views/ServerErrorView.vue'), meta: { error: true } },
    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue'), meta: { error: true } },
  ],
});

// Los ids de las direcciones son GUID y la API los da en minúsculas; las páginas los comparan con los suyos tal cual
// (la plantilla del vídeo con la de la dirección, por ejemplo), así que una dirección escrita con mayúsculas va a la
// misma página con los ids en minúsculas. Los códigos (invitación, pase, pago) no son GUID y se dejan como están.
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function lowerCaseIds(params: RouteParamsGeneric): RouteParamsGeneric | null {
  let changed = false;
  const result: RouteParamsGeneric = {};
  for (const [key, value] of Object.entries(params)) {
    const lower = typeof value === 'string' && GUID.test(value) ? value.toLowerCase() : value;
    if (lower !== value) changed = true;
    result[key] = lower;
  }
  return changed ? result : null;
}

const AGENDA_ROUTES = new Set(['agenda', 'agenda-attendance', 'my-library', 'agenda-follows']);

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  useLoadingStore().navigating = true;
  // Con una sesión guardada, la primera navegación espera a que la API diga si aún vale: así ninguna página pide nada con
  // un token que ya no vale y, si la página necesita sesión, se va a «Entrar».
  await auth.sessionChecked();
  // Una sesión que ha caducado con la web abierta se cierra aquí, antes de montar la página de destino.
  if (auth.isExpired()) auth.expire();

  // Los parámetros *Id van tal cual a las rutas de la API: uno que no sea un GUID (con %2F, ?, ..) podría cambiar la
  // petición, así que esa dirección no existe.
  if (Object.entries(to.params).some(([key, value]) => key.endsWith('Id') && typeof value === 'string' && value && !GUID.test(value))) {
    return { name: 'not-found', params: { pathMatch: to.path.split('/').filter(Boolean) }, replace: true };
  }

  const params = lowerCaseIds(to.params);
  if (params && to.name) return { name: to.name, params, query: to.query, hash: to.hash, replace: true };

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    // El administrador entra en todo lo que es para mirar (fichas, buscador...), no en lo que es de una cuenta.
    if (useAdminSessionStore().isActive) return to.meta.profileOnly ? { name: 'home' } : true;
    return { name: 'login', query: { redirect: to.fullPath } };
  }
  // La sesión acaba de terminar (caducada o rechazada al abrir la web): lo interno de una plantilla, también a «Entrar».
  if (to.meta.internal && auth.ending) return { name: 'login', query: { redirect: to.fullPath } };

  if (to.meta.guestOnly && auth.isAuthenticated) {
    return { name: 'home' };
  }

  // Los ajustes del jugador están dentro de «Mi perfil», y «Mi perfil» es solo del jugador.
  if (to.name === 'settings' && auth.isPlayer) return { name: 'my-profile', hash: '#ajustes', replace: true };
  if (to.name === 'my-profile' && auth.isAuthenticated && !auth.isPlayer) return auth.profileRoute ?? { name: 'settings' };
  // Las herramientas propias son de las cuentas de jugador y de técnico: el seguimiento, de los dos (el del técnico, dentro
  // de su Agenda); la biblioteca, solo del técnico. Cada cuenta tiene una sola agenda (la del técnico, la del club o la
  // del jugador, la de su plantilla): la dirección de la del técnico o de la del jugador lleva a la de quien entra.
  if (to.name === 'follows' && auth.isClub) return { name: 'home' };
  if (to.name === 'follows' && auth.isCoach) return { name: 'agenda-follows', query: to.query, hash: to.hash, replace: true };
  if (to.name === 'agenda-follows' && auth.isPlayer) return { name: 'follows', query: to.query, hash: to.hash, replace: true };
  if ((to.name === 'agenda' || to.name === 'player-agenda') && auth.isAuthenticated) {
    const own = auth.isCoach ? 'agenda' : auth.isClub ? 'club-agenda' : 'player-agenda';
    if (to.name !== own) return { name: own, query: to.query, replace: true };
  }
  if (AGENDA_ROUTES.has(String(to.name)) && auth.isAuthenticated && !auth.isCoach) return { name: 'home' };

  // Las convocatorias de partido que se firman son solo del jugador: a las otras cuentas, su propia agenda.
  if (to.name === 'my-callups' && auth.isAuthenticated && !auth.isPlayer) return { name: auth.isCoach ? 'agenda' : 'club-agenda', replace: true };
  return true;
});

// Tras desplegar una versión nueva, una pestaña abierta con la anterior pide trozos de página que ya no existen: se
// recarga una vez en la página a la que iba, que ya trae la versión nueva.
const STALE_CHUNK = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i;
const RELOAD_KEY = 'tt.reloaded-for';

function reloadInto(path: string) {
  try {
    if (sessionStorage.getItem(RELOAD_KEY) === path) return false;
    sessionStorage.setItem(RELOAD_KEY, path);
  } catch {
    /* sin almacenamiento: se recarga igualmente */
  }
  window.location.assign(path);
  return true;
}

router.afterEach(() => {
  useLoadingStore().navigating = false;
  try { sessionStorage.removeItem(RELOAD_KEY); } catch { /* sin almacenamiento */ }
});
router.onError((error, to) => {
  useLoadingStore().navigating = false;
  if (STALE_CHUNK.test(String((error as Error)?.message ?? error)) && reloadInto(to?.fullPath ?? window.location.pathname)) return;
  console.error('No se ha podido cargar la página.', error);
});
// Durante una navegación el error sigue hasta router.onError, que sabe a qué página iba; fuera de ellas (un import
// dinámico dentro de una página ya abierta) se recarga la actual.
window.addEventListener('vite:preloadError', (event) => {
  if (useLoadingStore().navigating) return;
  if (reloadInto(window.location.pathname + window.location.search)) event.preventDefault();
});

export default router;
