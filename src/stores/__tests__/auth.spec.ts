import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { ApiError } from '@/api/http';
import { useAdminSessionStore } from '@/stores/adminSession';
import { ACCOUNT_KEY, TOKEN_KEY, TOKEN_UNTIL_KEY, useAuthStore } from '@/stores/auth';
import {
  authResponse,
  clubAccount,
  clubTeam,
  coachAccount,
  fakeJwt,
  playerAccount,
  playerSquad,
  squadSummary,
  storeSession,
} from '@/test/factories';

beforeEach(() => {
  setActivePinia(createPinia());
});

afterEach(() => {
  vi.useRealTimers();
});

describe('auth: entrar y salir', () => {
  it('al entrar guarda el token, su caducidad y la cuenta, y cierra la del administrador', async () => {
    const admin = useAdminSessionStore();
    admin.session = { token: 'admin', userName: 'admin', expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
    const session = authResponse({ account: coachAccount() });
    const login = vi.spyOn(api.auth, 'login').mockResolvedValue(session);
    const auth = useAuthStore();

    await auth.login({ email: 'pepe@club.es', password: 'Secreta-123', rememberMe: true });

    expect(login).toHaveBeenCalledWith({ email: 'pepe@club.es', password: 'Secreta-123', rememberMe: true });
    expect(auth.isAuthenticated).toBe(true);
    expect(auth.token).toBe(session.accessToken);
    expect(localStorage.getItem(TOKEN_KEY)).toBe(session.accessToken);
    expect(Number(localStorage.getItem(TOKEN_UNTIL_KEY))).toBeGreaterThan(Date.now());
    expect(JSON.parse(localStorage.getItem(ACCOUNT_KEY)!)).toEqual(session.account);
    expect(localStorage.getItem('tt.active-session')).toMatch(/^user:/);
    expect(admin.session).toBeNull();
  });

  it('la caducidad se cuenta con la duración del token desde ahora, aunque el reloj del servidor vaya distinto', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-05T10:00:00Z'));
    // Token emitido «hace una hora» según el servidor: dura 15 minutos igualmente.
    const serverNow = Math.floor(Date.now() / 1000) - 3_600;
    const token = fakeJwt({ iat: serverNow, exp: serverNow + 900 });
    vi.spyOn(api.auth, 'login').mockResolvedValue(authResponse({ accessToken: token }));
    const auth = useAuthStore();

    await auth.login({ email: 'a@b.es', password: 'x', rememberMe: false });

    expect(Number(localStorage.getItem(TOKEN_UNTIL_KEY))).toBe(Date.now() + 900_000);
    expect(auth.isExpired()).toBe(false);
    vi.advanceTimersByTime(900_000 - 31_000);
    expect(auth.isExpired()).toBe(false);
    vi.advanceTimersByTime(2_000);
    // Medio minuto antes de caducar ya no se usa.
    expect(auth.isExpired()).toBe(true);
  });

  it('darse de alta y cambiar la contraseña también abren la sesión', async () => {
    const auth = useAuthStore();
    vi.spyOn(api.auth, 'register').mockResolvedValue(authResponse({ accessToken: 'alta' }));
    vi.spyOn(api.auth, 'changePassword').mockResolvedValue(authResponse({ accessToken: 'otra-clave' }));

    await auth.register({} as never);
    expect(auth.token).toBe('alta');
    await auth.changePassword({} as never);
    expect(auth.token).toBe('otra-clave');
  });

  it('«Salir» cierra la sesión en el servidor con el token y lo olvida todo', () => {
    const { token } = storeSession();
    const logout = vi.spyOn(api.auth, 'logout').mockResolvedValue(undefined);
    const auth = useAuthStore();

    auth.logout();

    expect(logout).toHaveBeenCalledWith(token);
    expect(auth.token).toBeNull();
    expect(auth.account).toBeNull();
    expect(auth.expired).toBe(false);
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(localStorage.getItem(ACCOUNT_KEY)).toBeNull();
  });

  it('con el token ya caducado, «Salir» no lo manda (solo la cookie)', () => {
    storeSession({ untilMs: Date.now() - 1_000 });
    const logout = vi.spyOn(api.auth, 'logout').mockResolvedValue(undefined);
    vi.spyOn(api.auth, 'refresh').mockResolvedValue(null);

    useAuthStore().logout();

    expect(logout).toHaveBeenCalledWith(undefined);
  });

  it('expire olvida la sesión y lo apunta para explicarlo en «Entrar»', () => {
    storeSession();
    const auth = useAuthStore();

    auth.expire();

    expect(auth.token).toBeNull();
    expect(auth.expired).toBe(true);
    expect(auth.ending).toBe(true);
    auth.settled();
    expect(auth.ending).toBe(false);
  });

  it('expire con otro token (una respuesta tardía) no cierra la sesión abierta después', () => {
    const { token } = storeSession();
    const auth = useAuthStore();

    auth.expire('token-de-antes');

    expect(auth.token).toBe(token);
    expect(auth.expired).toBe(false);
  });
});

describe('auth: la cuenta', () => {
  it('recupera la sesión guardada al crearse', () => {
    const { token, account } = storeSession({ token: fakeJwt({ sid: 'sesion-42' }) });
    const auth = useAuthStore();

    expect(auth.token).toBe(token);
    expect(auth.account).toEqual(account);
    expect(auth.sessionKey).toBe('sesion-42');
  });

  it('una cuenta guardada que no se puede leer no rompe la web', () => {
    localStorage.setItem(TOKEN_KEY, fakeJwt());
    localStorage.setItem(ACCOUNT_KEY, '{roto');

    const auth = useAuthStore();

    expect(auth.isAuthenticated).toBe(true);
    expect(auth.account).toBeNull();
    expect(auth.displayName).toBe('');
  });

  it('técnico: sus plantillas, equipos, competiciones y perfil', () => {
    const first = squadSummary({ teamName: 'CD Vallobín' });
    const second = squadSummary({ teamId: first.teamId, competitionId: first.competitionId });
    const account = coachAccount([first, second]);
    storeSession({ account });
    const auth = useAuthStore();

    expect(auth.isCoach).toBe(true);
    expect(auth.isPlayer || auth.isClub).toBe(false);
    expect(auth.displayName).toBe('Pepe Rivero');
    expect(auth.myTeamIds).toEqual([first.teamId]);
    expect(auth.myCompetitionIds).toEqual([first.competitionId]);
    expect(auth.isStaffOf(second.id)).toBe(true);
    expect(auth.isMySquad(first.id)).toBe(true);
    expect(auth.isMySquad('otra')).toBe(false);
    expect(auth.isIndependent).toBe(false);
    expect(auth.profileRoute).toEqual({ name: 'coach', params: { coachId: account.coach!.id } });
  });

  it('técnico sin plantillas y jugador sin equipo trabajan por su cuenta', () => {
    storeSession({ account: coachAccount([]) });
    expect(useAuthStore().isIndependent).toBe(true);

    setActivePinia(createPinia());
    storeSession({ account: playerAccount(null) });
    const auth = useAuthStore();
    expect(auth.isIndependent).toBe(true);
    expect(auth.profileRoute).toEqual({ name: 'my-profile' });
  });

  it('jugador: su plantilla cuenta como propia', () => {
    const squad = playerSquad();
    storeSession({ account: playerAccount(squad) });
    const auth = useAuthStore();

    expect(auth.isPlayer).toBe(true);
    expect(auth.playerSquad).toEqual(squad);
    expect(auth.isMyTeam(squad.teamId)).toBe(true);
    expect(auth.isMySquad(squad.squadId)).toBe(true);
    expect(auth.isStaffOf(squad.squadId)).toBe(false);
  });

  it('club: sus equipos, el escudo del primero que lo tenga y sin «Mi perfil»', () => {
    const teams = [clubTeam({ teamCrestUrl: null }), clubTeam({ teamCrestUrl: '/crest.png', competitionId: null })];
    storeSession({ account: clubAccount(teams) });
    const auth = useAuthStore();

    expect(auth.isClub).toBe(true);
    expect(auth.displayName).toBe('CD Vallobín');
    expect(auth.myTeamIds).toEqual(teams.map((t) => t.teamId));
    expect(auth.myCompetitionIds).toEqual([teams[0]!.competitionId]);
    expect(auth.clubCrestUrl).toBe('/crest.png');
    expect(auth.profileRoute).toBeNull();
  });

  it('los cambios de la cuenta se guardan en el navegador', () => {
    storeSession({ account: coachAccount([]) });
    const auth = useAuthStore();
    const squad = squadSummary();

    auth.setCoachSquads([squad]);

    expect(auth.coachSquads).toEqual([squad]);
    expect(JSON.parse(localStorage.getItem(ACCOUNT_KEY)!).coach.squads).toEqual([squad]);
  });

  it('refreshAccount trae la cuenta al día', async () => {
    storeSession({ account: coachAccount([]) });
    const fresh = coachAccount([squadSummary()]);
    vi.spyOn(api.auth, 'me').mockResolvedValue(fresh);
    const auth = useAuthStore();

    await auth.refreshAccount();

    expect(auth.account).toEqual(fresh);
  });

  it('refreshAccount sin cuenta (204) renueva la sesión y, si no se puede, la olvida', async () => {
    storeSession();
    vi.spyOn(api.auth, 'me').mockResolvedValue(null);
    vi.spyOn(api.auth, 'refresh').mockRejectedValue(new ApiError(0, {}));
    const auth = useAuthStore();

    await auth.refreshAccount();

    expect(auth.token).toBeNull();
    expect(auth.expired).toBe(true);
  });
});

describe('auth: renovar la sesión', () => {
  it('renueva con la cookie y se queda con el token nuevo y la cuenta al día', async () => {
    storeSession();
    const fresh = authResponse({ accessToken: fakeJwt({ jti: 'b' }), account: playerAccount() });
    vi.spyOn(api.auth, 'refresh').mockResolvedValue(fresh);
    const auth = useAuthStore();

    await expect(auth.renew()).resolves.toBe('renewed');

    expect(auth.token).toBe(fresh.accessToken);
    expect(auth.isPlayer).toBe(true);
    expect(localStorage.getItem(TOKEN_KEY)).toBe(fresh.accessToken);
  });

  it('dos renovaciones a la vez piden una sola', async () => {
    storeSession();
    const refresh = vi.spyOn(api.auth, 'refresh').mockResolvedValue(authResponse());
    const auth = useAuthStore();

    const results = await Promise.all([auth.renew(), auth.renew()]);

    expect(results).toEqual(['renewed', 'renewed']);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('si otra pestaña ya renovó, se queda con su token sin pedir otro', async () => {
    storeSession();
    const refresh = vi.spyOn(api.auth, 'refresh');
    const auth = useAuthStore();
    const other = fakeJwt({ jti: 'otra-pestana' });
    localStorage.setItem(TOKEN_KEY, other);

    await expect(auth.renew()).resolves.toBe('renewed');

    expect(refresh).not.toHaveBeenCalled();
    expect(auth.token).toBe(other);
  });

  it('si la API ya no la renueva, la sesión termina', async () => {
    storeSession();
    vi.spyOn(api.auth, 'refresh').mockResolvedValue(null);
    const auth = useAuthStore();

    await expect(auth.renew()).resolves.toBe('ended');

    expect(auth.token).toBeNull();
    expect(auth.expired).toBe(true);
  });

  it('sin conexión sigue con la que hay', async () => {
    const { token } = storeSession();
    vi.spyOn(api.auth, 'refresh').mockRejectedValue(new ApiError(0, {}));
    const auth = useAuthStore();

    await expect(auth.renew()).resolves.toBe('unreachable');

    expect(auth.token).toBe(token);
  });

  it('sin sesión no hay nada que renovar', async () => {
    await expect(useAuthStore().renew()).resolves.toBe('ended');
  });

  it('se renueva sola un minuto antes de caducar', async () => {
    vi.useFakeTimers();
    storeSession({ untilMs: Date.now() + 15 * 60_000 });
    const refresh = vi.spyOn(api.auth, 'refresh').mockResolvedValue(authResponse());
    useAuthStore();

    await vi.advanceTimersByTimeAsync(13 * 60_000);
    expect(refresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60_000 + 100);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('si no se pudo renovar, lo vuelve a intentar al poco', async () => {
    vi.useFakeTimers();
    storeSession({ untilMs: Date.now() + 61_000 });
    const refresh = vi.spyOn(api.auth, 'refresh').mockRejectedValueOnce(new ApiError(0, {})).mockResolvedValue(authResponse());
    useAuthStore();

    await vi.advanceTimersByTimeAsync(1_100);
    expect(refresh).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('al abrir la web comprueba la sesión guardada, sin esperar más de unos segundos', async () => {
    vi.useFakeTimers();
    storeSession();
    vi.spyOn(api.auth, 'me').mockReturnValue(new Promise(() => undefined));
    const auth = useAuthStore();
    let checked = false;

    void auth.sessionChecked().then(() => { checked = true; });
    await vi.advanceTimersByTimeAsync(2_900);
    expect(checked).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(checked).toBe(true);
  });

  it('con el token a punto de caducar, la comprobación al abrir lo renueva', async () => {
    storeSession({ untilMs: Date.now() + 30_000 });
    const refresh = vi.spyOn(api.auth, 'refresh').mockResolvedValue(authResponse());
    const me = vi.spyOn(api.auth, 'me');

    await useAuthStore().sessionChecked();

    expect(refresh).toHaveBeenCalled();
    expect(me).not.toHaveBeenCalled();
  });
});

describe('auth: varias pestañas', () => {
  it('si en otra pestaña se sale, aquí también termina', () => {
    storeSession();
    const auth = useAuthStore();
    localStorage.removeItem(TOKEN_KEY);

    auth.reloadFromStorage();

    expect(auth.isAuthenticated).toBe(false);
    expect(auth.ending).toBe(true);
    expect(auth.expired).toBe(false);
  });

  it('si en otra pestaña se entra, aquí se toma esa sesión', () => {
    const auth = useAuthStore();
    const { token } = storeSession({ account: clubAccount() });

    auth.reloadFromStorage();

    expect(auth.token).toBe(token);
    expect(auth.isClub).toBe(true);
    expect(auth.ending).toBe(false);
  });
});
