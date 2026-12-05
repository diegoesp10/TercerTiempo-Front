import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import type { RouteLocationRaw } from 'vue-router';
import { api } from '@/api';
import type { AccountDto, AuthResponse, ChangePasswordRequest, CoachDto, LoginRequest, PlayerDto, RegisterRequest, SquadSummaryDto } from '@/types/api';
import { useAdminSessionStore } from './adminSession';
import { markActiveSession } from './sessionSync';

export const TOKEN_KEY = 'tt.token';
export const ACCOUNT_KEY = 'tt.account';
export const TOKEN_UNTIL_KEY = 'tt.token-until';
// Un token se deja de usar medio minuto antes de que caduque: ninguna petición sale con uno que la API ya no acepta.
const EXPIRY_MARGIN_MS = 30_000;
// El token de acceso dura poco (15 minutos) y se renueva solo un minuto antes de caducar: casi ninguna petición tiene
// que esperar a la renovación.
const RENEW_LEAD_MS = 60_000;
// Si no se ha podido renovar (sin conexión, la API reiniciándose), se vuelve a intentar al poco.
const RENEW_RETRY_MS = 15_000;
// Cerrojo del navegador (Web Locks) con el que las pestañas renuevan de una en una.
const RENEW_LOCK = 'tt.session-renew';
const CHECK_WAIT_MS = 3_000;
// Lo más que espera un setTimeout del navegador; con más, salta en el momento.
const MAX_TIMER_MS = 0x7fffffff;

/**
 * Cómo acaba una renovación: 'renewed', token nuevo (o el que acaba de conseguir otra pestaña); 'ended', la API ya no
 * renueva la sesión (caducada, cerrada en otro sitio, otra contraseña) y se ha olvidado; 'unreachable', sin conexión o la
 * API no responde: se sigue con la que hay y se reintenta.
 */
export type RenewResult = 'renewed' | 'ended' | 'unreachable';

function readAccount(): AccountDto | null {
  try {
    return JSON.parse(localStorage.getItem(ACCOUNT_KEY) ?? 'null') as AccountDto | null;
  } catch {
    return null;
  }
}

/**
 * Cuándo se emitió y cuándo caduca un token (segundos) y su sesión (la misma en todas sus renovaciones), según su
 * contenido: es el nuestro, no hace falta la firma.
 */
function tokenTimes(token: string): { iat?: number; exp?: number; sid?: string } {
  try {
    const base64 = (token.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))) as { iat?: number; exp?: number; sid?: string };
  } catch {
    return {};
  }
}

/**
 * Hasta cuándo vale un token recién recibido, con el reloj de este dispositivo: su duración (exp − iat) a partir de
 * ahora, así da igual que el reloj vaya adelantado o atrasado respecto al del servidor. Si no se sabe, no caduca aquí:
 * ya lo dirá la API.
 */
function untilOf(token: string, expiresAt: string): number {
  const { iat, exp } = tokenTimes(token);
  if (iat && exp) return Date.now() + (exp - iat) * 1000;
  const until = exp ? exp * 1000 : Date.parse(expiresAt);
  return Number.isFinite(until) ? until : Number.POSITIVE_INFINITY;
}

/** La caducidad apuntada al entrar; la de un token guardado antes de apuntarla, la suya con el reloj de este dispositivo. */
function readUntil(token: string): number {
  const stored = Number(localStorage.getItem(TOKEN_UNTIL_KEY));
  if (stored > 0) return stored;
  const { exp } = tokenTimes(token);
  return exp ? exp * 1000 : Number.POSITIVE_INFINITY;
}

/**
 * Sesión: token JWT y cuenta (jugador con su plantilla, técnico con sus plantillas o club), persistidos en localStorage.
 * Entrar con una cuenta cierra la sesión de administrador (ver sessionSync).
 *
 * El token de acceso dura poco y la sesión se renueva sola (renew) con una cookie que el código de la web no puede leer:
 * un minuto antes de que caduque, al abrir la web con uno caducado y, si hace falta, antes de una petición (http.ts) o
 * tras un 401. Sin «Mantener la sesión iniciada», la cookie se borra al cerrar el navegador.
 *
 * Nada que necesite la sesión se pide sin una que valga: la guardada se comprueba al abrir la web (sessionChecked, que
 * espera la primera navegación), un token caducado no llega a salir (http.ts lo renueva antes) y, si la API deja de
 * renovar la sesión (caducada, cerrada en otro sitio, otra contraseña, cuenta borrada), se olvida (expire) y no se le
 * vuelve a pedir nada con ella. Al terminar así, la web sale de lo privado (sessionSync).
 */
export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(null);
  const account = ref<AccountDto | null>(null);
  let until = Number.POSITIVE_INFINITY;
  let renewTimer: ReturnType<typeof setTimeout> | null = null;
  let renewing: Promise<RenewResult> | null = null;
  /** La sesión caducó o dejó de valer sin pulsar «Salir»: «Entrar» lo explica. */
  const expired = ref(false);
  /**
   * La sesión acaba de terminar sin «Salir» (caducada, rechazada por la API o cerrada en otra pestaña) y la web aún no ha
   * salido de la página que la usaba: lo que esa página pida no sale sin token (http.ts), sería un 401 de la API.
   */
  const ending = ref(false);
  /**
   * Recuperar la contraseña: el email que se lleva de «Entrar» a «¿Has olvidado tu contraseña?» y, con la contraseña nueva
   * puesta (passwordReset), de vuelta a «Entrar» con el aviso. Solo en memoria: nunca en la dirección ni en el navegador.
   */
  const recoveryEmail = ref<string | null>(null);
  const passwordReset = ref(false);

  const isAuthenticated = computed(() => token.value !== null);
  /**
   * La sesión abierta, que no cambia al renovar el token (cada 15 minutos): para lo que se guarda por sesión (cachés,
   * selecciones) o se rehace al entrar o salir. Los tokens sin sesión renovable (de antes), el propio token.
   */
  const sessionKey = computed(() => (token.value ? tokenTimes(token.value).sid ?? token.value : null));
  const isCoach = computed(() => account.value?.type === 'Coach');
  const isPlayer = computed(() => account.value?.type === 'Player');
  const isClub = computed(() => account.value?.type === 'Club');

  const player = computed(() => account.value?.player ?? null);
  const coach = computed(() => account.value?.coach ?? null);
  const club = computed(() => account.value?.club ?? null);
  const displayName = computed(() => player.value?.displayName ?? coach.value?.displayName ?? club.value?.name ?? '');
  /** Insignia del club: el escudo de su primer equipo con escudo (los filiales comparten el del club). */
  const clubCrestUrl = computed(() => club.value?.teams.find((t) => t.teamCrestUrl)?.teamCrestUrl ?? null);

  /** Plantilla a la que está vinculado el jugador (null si todavía no se ha vinculado). */
  const playerSquad = computed(() => player.value?.squad ?? null);
  /** Plantillas en cuyo cuerpo técnico está el técnico. */
  const coachSquads = computed<SquadSummaryDto[]>(() => coach.value?.squads ?? []);
  /**
   * Jugador sin plantilla o técnico sin ninguna: trabaja por su cuenta, sin club (seguimiento y, el técnico, su
   * biblioteca, su planificación y las previas), con su licencia individual. Lo mismo que calcula la API.
   */
  const isIndependent = computed(
    () => (isPlayer.value && !playerSquad.value) || (isCoach.value && coachSquads.value.length === 0),
  );

  /**
   * «Mi perfil»: el del técnico (su página pública) o el del jugador (su cuenta: foto, quién ve su perfil, ajustes y su
   * plantilla; también sin plantilla); null para el club, que tiene los ajustes.
   */
  const profileRoute = computed<RouteLocationRaw | null>(() => {
    if (coach.value) return { name: 'coach', params: { coachId: coach.value.id } };
    return player.value ? { name: 'my-profile' } : null;
  });

  /** Equipos propios: los de las plantillas del técnico, el del jugador y los del club. */
  const myTeamIds = computed(() => {
    const ids = coachSquads.value.map((s) => s.teamId);
    if (playerSquad.value) ids.push(playerSquad.value.teamId);
    for (const team of club.value?.teams ?? []) ids.push(team.teamId);
    return [...new Set(ids)];
  });

  /** Competiciones de esos equipos, la principal primero: es la que se abre por defecto en buscadores y clasificaciones. */
  const myCompetitionIds = computed(() => {
    const ids: string[] = [];
    if (playerSquad.value) ids.push(playerSquad.value.competitionId);
    ids.push(...coachSquads.value.map((s) => s.competitionId));
    ids.push(...(club.value?.teams ?? []).map((t) => t.competitionId).filter((id): id is string => !!id));
    return [...new Set(ids)];
  });

  const mySquadIds = computed(() => {
    const ids = coachSquads.value.map((s) => s.id);
    if (playerSquad.value) ids.push(playerSquad.value.squadId);
    return ids;
  });

  const isMyTeam = (teamId: string) => myTeamIds.value.includes(teamId);
  const isMySquad = (squadId: string) => mySquadIds.value.includes(squadId);
  /** ¿Forma parte del cuerpo técnico de esta plantilla? */
  const isStaffOf = (squadId: string) => coachSquads.value.some((s) => s.id === squadId);

  /** Entrar, darse de alta o cambiar la contraseña; con `renewal`, el token nuevo de la misma sesión. */
  function setSession(session: AuthResponse, renewal = false) {
    if (!renewal) {
      useAdminSessionStore().end();
      markActiveSession('user');
    }
    until = untilOf(session.accessToken, session.expiresAt);
    // La caducidad antes que el token: otra pestaña que oiga el cambio la encuentra ya al leerlo.
    localStorage.setItem(TOKEN_UNTIL_KEY, String(until));
    token.value = session.accessToken;
    localStorage.setItem(TOKEN_KEY, session.accessToken);
    expired.value = false;
    ending.value = false;
    scheduleRenewal();
    setAccount(session.account);
  }

  /** ¿El token ya no se puede usar? (o está a punto de caducar). */
  function isExpired() {
    return token.value !== null && Date.now() >= until - EXPIRY_MARGIN_MS;
  }

  /**
   * La sesión se renueva un poco antes de que caduque el token aunque la página no pida nada (una pestaña abierta sin
   * tocar). Si no se puede, se reintenta al poco; si la API ya no la renueva, termina y se sale de lo privado.
   */
  function scheduleRenewal(wait = until - RENEW_LEAD_MS - Date.now()) {
    if (renewTimer) clearTimeout(renewTimer);
    renewTimer = null;
    if (!token.value || !Number.isFinite(until)) return;
    renewTimer = setTimeout(() => {
      renewTimer = null;
      if (!token.value) return;
      // Un temporizador que salta antes (el máximo del navegador) o una renovación hecha en otra pestaña.
      if (Date.now() < until - RENEW_LEAD_MS) return scheduleRenewal();
      void renew().then((result) => {
        if (result === 'unreachable') scheduleRenewal(RENEW_RETRY_MS);
      });
    }, Math.min(Math.max(0, wait), MAX_TIMER_MS));
  }

  /**
   * Renueva la sesión con la cookie: token nuevo y la cuenta al día. Una renovación a la vez en la pestaña y, con Web
   * Locks, en todo el navegador: si mientras esperaba su turno otra pestaña ha renovado (la cookie ya es otra), esta se
   * queda con su token sin pedir otro.
   */
  function renew(): Promise<RenewResult> {
    const stale = token.value;
    if (!stale) return Promise.resolve('ended');
    renewing ??= inTurn(() => renewFrom(stale)).finally(() => {
      renewing = null;
    });
    return renewing;
  }

  async function renewFrom(stale: string): Promise<RenewResult> {
    if (localStorage.getItem(TOKEN_KEY) !== stale) reloadFromStorage();
    if (token.value !== stale) return token.value ? 'renewed' : 'ended';
    let session: AuthResponse | null;
    try {
      session = await api.auth.refresh();
    } catch {
      return 'unreachable';
    }
    // Mientras tanto se ha salido o ha entrado otra cuenta: manda lo de ahora.
    if (token.value !== stale) return token.value ? 'renewed' : 'ended';
    if (!session) {
      expire(stale);
      return 'ended';
    }
    setSession(session, true);
    return 'renewed';
  }

  async function inTurn(task: () => Promise<RenewResult>): Promise<RenewResult> {
    const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
    return locks ? await locks.request(RENEW_LOCK, task) : await task();
  }

  function restore() {
    token.value = localStorage.getItem(TOKEN_KEY);
    until = token.value ? readUntil(token.value) : Number.POSITIVE_INFINITY;
    account.value = token.value ? readAccount() : null;
    scheduleRenewal();
  }

  function clear() {
    token.value = null;
    account.value = null;
    until = Number.POSITIVE_INFINITY;
    scheduleRenewal();
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_UNTIL_KEY);
    localStorage.removeItem(ACCOUNT_KEY);
  }

  function setAccount(value: AccountDto) {
    account.value = value;
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(value));
  }

  function setPlayer(value: PlayerDto) {
    if (!account.value) return;
    setAccount({ ...account.value, player: value });
  }

  function setCoachSquads(squads: SquadSummaryDto[]) {
    if (!account.value?.coach) return;
    setAccount({ ...account.value, coach: { ...account.value.coach, squads } });
  }

  function setCoach(value: CoachDto) {
    if (!account.value) return;
    setAccount({ ...account.value, coach: value });
  }

  /**
   * «Salir»: la sesión se cierra en el servidor (su cookie deja de valer aunque alguien la hubiera copiado) y, con un token
   * que aún vale, sale al momento de la lista de gente en sesión de la administración.
   */
  function logout() {
    void api.auth.logout(token.value && !isExpired() ? token.value : undefined).catch(() => undefined);
    clear();
    expired.value = false;
    ending.value = false;
  }

  /**
   * La sesión ha caducado o la API ya no la acepta (la contraseña se cambió en otro sitio, la cuenta ya no existe): se
   * olvida sin pedirle nada más a la API. Con `found`, solo si es esa: una respuesta tardía no cierra la que se abrió después.
   */
  function expire(found?: string | null) {
    if (!token.value || (found !== undefined && found !== token.value)) return;
    clear();
    expired.value = true;
    ending.value = true;
  }

  /** Otra pestaña ha entrado o salido: se toma lo que haya guardado. Si allí se ha cerrado la sesión, aquí también termina. */
  function reloadFromStorage() {
    const had = token.value !== null;
    const wasExpired = isExpired();
    restore();
    if (token.value) {
      expired.value = false;
      ending.value = false;
    } else if (had) {
      // Era la misma sesión y aquí también había caducado: «Entrar» lo explica igual que en la otra pestaña.
      if (wasExpired) expired.value = true;
      ending.value = true;
    }
  }

  /** La web ya ha salido de lo privado (o no hacía falta): se vuelve a pedir como visitante. */
  function settled() {
    ending.value = false;
  }

  async function login(request: LoginRequest) {
    setSession(await api.auth.login(request));
  }

  /** Cambia la contraseña: la API cierra todas las sesiones de la cuenta y abre una nueva para esta. */
  async function changePassword(request: ChangePasswordRequest) {
    setSession(await api.auth.changePassword(request));
  }

  async function register(request: RegisterRequest) {
    setSession(await api.auth.register(request));
  }

  /**
   * Vuelve a pedir la cuenta a la API (plantillas nuevas, vínculos, visibilidad...); sin cuenta (204), el token ya no vale
   * y se intenta renovar la sesión; si tampoco, se olvida.
   */
  async function refreshAccount() {
    const current = token.value;
    if (!current) return;
    const value = await api.auth.me();
    if (token.value !== current) return;
    if (value) setAccount(value);
    else if ((await renew()) === 'unreachable') expire(current);
  }

  /** La sesión guardada: con el token caducado o a punto, renovarla ya trae la cuenta al día. */
  async function checkSession() {
    if (!token.value) return;
    if (Date.now() >= until - RENEW_LEAD_MS) await renew();
    else await refreshAccount();
  }

  let check: Promise<void> | null = null;

  /**
   * Al abrir la web con una sesión guardada, la API dice si aún vale antes de que se pida nada con ella: la primera
   * navegación lo espera (router). Sin conexión se sigue con la guardada, y ya lo dirá la siguiente petición; con la API
   * colgada, como mucho unos segundos, y la comprobación sigue por detrás.
   */
  function sessionChecked(): Promise<void> {
    check ??= Promise.race([
      checkSession().catch(() => undefined),
      new Promise<void>((resolve) => setTimeout(resolve, CHECK_WAIT_MS)),
    ]);
    return check;
  }

  // Una sesión guardada con el token caducado se renueva al momento (restore programa la renovación) sin pedir nada con él.
  restore();

  return {
    token,
    account,
    expired,
    ending,
    recoveryEmail,
    passwordReset,
    isAuthenticated,
    sessionKey,
    isCoach,
    isPlayer,
    isClub,
    isIndependent,
    player,
    coach,
    club,
    clubCrestUrl,
    displayName,
    playerSquad,
    coachSquads,
    profileRoute,
    myTeamIds,
    myCompetitionIds,
    isMyTeam,
    isMySquad,
    isStaffOf,
    login,
    register,
    changePassword,
    logout,
    expire,
    renew,
    isExpired,
    sessionChecked,
    reloadFromStorage,
    settled,
    setAccount,
    setPlayer,
    setCoachSquads,
    setCoach,
    refreshAccount,
  };
});
