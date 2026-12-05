import { createPinia, setActivePinia } from 'pinia';
import { defineComponent } from 'vue';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import router from '@/router';
import { squadAgendaLocation } from '@/router/squadAgenda';
import { useAdminSessionStore } from '@/stores/adminSession';
import { useAuthStore } from '@/stores/auth';
import { useLoadingStore } from '@/stores/loading';
import { clubAccount, clubTeam, coachAccount, playerAccount, playerSquad, squadSummary, storeSession } from '@/test/factories';

// Las guardas del router son lo que se prueba: las páginas no se cargan (cada ruta pinta un componente vacío).
const Page = defineComponent({ render: () => null });

beforeAll(() => {
  for (const record of router.getRoutes()) if (record.components) record.components = { default: Page };
});

beforeEach(async () => {
  setActivePinia(createPinia());
  await router.push('/');
  // La sesión de cada test se deja en el navegador antes de crear sus stores: se empieza con unos nuevos.
  setActivePinia(createPinia());
});

const GUID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const go = async (to: string) => {
  await router.push(to);
  return router.currentRoute.value;
};

describe('guardas del router', () => {
  it('lo que pide sesión manda a «Entrar» y vuelve después', async () => {
    const route = await go('/mis-pases?filtro=video');

    expect(route.name).toBe('login');
    expect(route.query.redirect).toBe('/mis-pases?filtro=video');
  });

  it('con sesión, «Entrar» y «Registro» llevan a la portada', async () => {
    storeSession();

    expect((await go('/login')).name).toBe('home');
    expect((await go('/registro')).name).toBe('home');
  });

  it('el administrador mira lo que pide sesión, pero no entra en lo que es de una cuenta', async () => {
    useAdminSessionStore().session = { token: 'admin', userName: 'diego', expiresAt: new Date(Date.now() + 3_600_000).toISOString() };

    expect((await go('/buscar')).name).toBe('search');
    expect((await go('/mis-pases')).name).toBe('home');
  });

  it('un id que no es un GUID no existe (no llega a la API)', async () => {
    const route = await go('/partidos/..%2Fadmin');

    expect(route.name).toBe('not-found');
  });

  it('los GUID escritos en mayúsculas se pasan a minúsculas', async () => {
    const route = await go(`/partidos/${GUID.toUpperCase()}?tab=acta`);

    expect(route.name).toBe('match');
    expect(route.params.matchId).toBe(GUID);
    expect(route.query.tab).toBe('acta');
  });

  it('una sesión caducada al navegar se cierra antes de montar la página', async () => {
    storeSession({ untilMs: Date.now() - 60_000 });
    vi.spyOn(api.auth, 'refresh').mockResolvedValue(null);

    const route = await go('/mis-pases');

    expect(route.name).toBe('login');
    expect(useAuthStore().expired).toBe(true);
  });

  it('mientras navega, la barra de carga lo dice', async () => {
    const loading = useLoadingStore();
    const seen: boolean[] = [];
    const stop = router.beforeResolve(() => { seen.push(loading.navigating); });

    await go('/liga');
    stop();

    expect(seen).toEqual([true]);
    expect(loading.navigating).toBe(false);
  });
});

describe('cada cuenta, a su sitio', () => {
  it('los ajustes del jugador están en «Mi perfil»', async () => {
    storeSession({ account: playerAccount() });

    const route = await go('/ajustes');

    expect(route.name).toBe('my-profile');
    expect(route.hash).toBe('#ajustes');
  });

  it('«Mi perfil» del técnico es su página pública', async () => {
    const account = coachAccount();
    storeSession({ account });

    const route = await go('/mi-perfil');

    expect(route.name).toBe('coach');
    expect(route.params.coachId).toBe(account.coach!.id);
  });

  it('cada cuenta tiene una sola agenda', async () => {
    storeSession({ account: coachAccount() });
    expect((await go('/mi-agenda?plantilla=x')).name).toBe('agenda');

    setActivePinia(createPinia());
    storeSession({ account: clubAccount() });
    expect((await go('/agenda')).name).toBe('club-agenda');
  });

  it('«Mis convocatorias» del jugador es una pestaña de su agenda; la dirección de antes lleva a ella', async () => {
    storeSession({ account: playerAccount() });
    expect((await go('/mi-agenda/convocatorias')).name).toBe('my-callups');
    expect((await go('/mis-convocatorias')).fullPath).toBe('/mi-agenda/convocatorias');

    // Las demás cuentas no firman convocatorias: van a su propia agenda.
    setActivePinia(createPinia());
    storeSession({ account: coachAccount() });
    await go('/liga');
    expect((await go('/mis-convocatorias')).name).toBe('agenda');

    setActivePinia(createPinia());
    storeSession({ account: clubAccount() });
    await go('/liga');
    expect((await go('/mi-agenda/convocatorias')).name).toBe('club-agenda');
  });

  it('el seguimiento: el técnico lo tiene en su agenda; el club, no lo tiene', async () => {
    storeSession({ account: coachAccount() });
    expect((await go('/seguimiento')).name).toBe('agenda-follows');

    setActivePinia(createPinia());
    storeSession({ account: clubAccount() });
    expect((await go('/seguimiento')).name).toBe('home');
  });

  it('la biblioteca de ejercicios es solo del técnico', async () => {
    storeSession({ account: playerAccount() });

    expect((await go('/agenda/biblioteca')).name).toBe('home');
  });

  it('la asistencia del técnico es una pestaña de su agenda, con la plantilla en la dirección; el jugador y el club, no la tienen ahí', async () => {
    storeSession({ account: coachAccount() });
    const route = await go('/agenda/asistencia?plantilla=x');
    expect(route.name).toBe('agenda-attendance');
    expect(route.query.plantilla).toBe('x');

    setActivePinia(createPinia());
    storeSession({ account: playerAccount() });
    expect((await go('/agenda/asistencia')).name).toBe('home');

    setActivePinia(createPinia());
    storeSession({ account: clubAccount() });
    expect((await go('/agenda/asistencia')).name).toBe('home');
  });

  it('la antigua agenda de la plantilla lleva a la agenda de quien entra, con esa plantilla elegida', async () => {
    const squad = squadSummary({ id: GUID });
    storeSession({ account: coachAccount([squad]) });

    const route = await go(`/plantillas/${GUID}/entrenamientos?sesion=s1`);

    expect(route.name).toBe('agenda');
    expect(route.query).toEqual({ plantilla: GUID, sesion: 's1' });
  });
});

describe('squadAgendaLocation', () => {
  it('técnico de esa plantilla, club de ese equipo y jugador de esa plantilla tienen su agenda', () => {
    const squad = squadSummary();
    storeSession({ account: coachAccount([squad]) });
    expect(squadAgendaLocation(squad.id)).toEqual({ name: 'agenda', query: { plantilla: squad.id } });
    expect(squadAgendaLocation('otra')).toBeNull();

    setActivePinia(createPinia());
    const team = clubTeam();
    storeSession({ account: clubAccount([team]) });
    expect(squadAgendaLocation(team.squadId!, 'sesion-1')).toEqual({ name: 'club-agenda', query: { plantilla: team.squadId, sesion: 'sesion-1' } });

    setActivePinia(createPinia());
    const own = playerSquad();
    storeSession({ account: playerAccount(own) });
    expect(squadAgendaLocation(own.squadId)).toEqual({ name: 'player-agenda', query: {} });
  });

  it('sin sesión no hay agenda', () => {
    expect(squadAgendaLocation('x')).toBeNull();
  });
});
