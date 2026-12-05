import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';
import { describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { clubAccount, clubTeam, coachAccount, squadSummary, storeSession } from '@/test/factories';
import type { SquadDetailDto } from '@/types/api';
import type { ClubAgendaDto } from '@/types/clubAgenda';
import AgendaLayoutView from '@/views/personal/AgendaLayoutView.vue';
import AgendaView from '@/views/personal/AgendaView.vue';
import AgendaAttendanceView from '@/views/personal/AgendaAttendanceView.vue';
import ClubAgendaView from '@/views/club/ClubAgendaView.vue';

// La asistencia y los calendarios, de mentira: lo que se prueba es dónde sale cada cosa (pestaña Asistencia o calendario).
// Van con __esModule: las vistas los cargan con defineAsyncComponent, que así toma su `default`.
vi.mock('@/components/trainings/attendance/TrainingAttendancePanel.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    __esModule: true,
    default: defineComponent({
      props: { squadId: { type: String, required: true } },
      setup: (props) => () => h('section', { 'data-test': 'attendance', 'data-squad': props.squadId }, 'Asistencia a los entrenamientos'),
    }),
  };
});
vi.mock('@/components/personal/AgendaCalendar.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return { __esModule: true, default: defineComponent({ setup: () => () => h('div', { 'data-test': 'calendar' }) }) };
});
vi.mock('@/components/trainings/TrainingCalendar.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return { __esModule: true, default: defineComponent({ setup: () => () => h('div', { 'data-test': 'calendar' }) }) };
});

const Page = defineComponent({ render: () => null });

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Page },
      {
        path: '/agenda',
        component: AgendaLayoutView,
        children: [
          { path: '', name: 'agenda', component: Page },
          { path: 'asistencia', name: 'agenda-attendance', component: Page },
          { path: 'biblioteca', name: 'my-library', component: Page },
          { path: 'seguimiento', name: 'agenda-follows', component: Page },
        ],
      },
      { path: '/club/agenda', name: 'club-agenda', component: Page },
      { path: '/licencias', name: 'licenses', component: Page },
      { path: '/plantillas/:squadId/partidos/:matchId', name: 'sheet', component: Page },
    ],
  });
}

async function render(component: unknown, at: string) {
  const router = makeRouter();
  await router.push(at);
  const wrapper = mount(component as never, { global: { plugins: [router] } });
  await flushPromises();
  await flushPromises();
  return { wrapper, router };
}

function mockSquadApis() {
  vi.spyOn(api.licensing, 'status').mockResolvedValue({ accountLicensed: true } as never);
  vi.spyOn(api.trainings, 'catalog').mockResolvedValue({ kinds: [], exerciseTypes: [] } as never);
  vi.spyOn(api.trainings, 'exercises').mockResolvedValue([]);
  vi.spyOn(api.trainings, 'agenda').mockResolvedValue([]);
  vi.spyOn(api.personal, 'exercises').mockResolvedValue([]);
  vi.spyOn(api.personal, 'planned').mockResolvedValue([]);
  vi.spyOn(api.squads, 'get').mockResolvedValue({ players: [], leftPlayers: [], canManage: false, canSupervise: true } as unknown as SquadDetailDto);
}

describe('Agenda del técnico: la asistencia, en su pestaña', () => {
  it('con plantilla, arriba sale la pestaña «Asistencia» y se lleva la plantilla elegida', async () => {
    const squad = squadSummary({ teamName: 'CD Vallobín' });
    storeSession({ account: coachAccount([squad, squadSummary({ teamName: 'Vallobín B' })]) });

    const { wrapper } = await render(RouterView, `/agenda?plantilla=${squad.id}`);

    const tabs = wrapper.findAll('a').map((a) => ({ text: a.text(), href: a.attributes('href') }));
    expect(tabs.map((t) => t.text)).toEqual(['Calendario', 'Asistencia', 'Biblioteca', 'Seguimiento']);
    expect(tabs[1]!.href).toBe(`/agenda/asistencia?plantilla=${squad.id}`);
  });

  it('sin plantillas no hay pestaña de asistencia', async () => {
    storeSession({ account: coachAccount([]) });

    const { wrapper } = await render(RouterView, '/agenda');

    expect(wrapper.findAll('a').map((a) => a.text())).toEqual(['Calendario', 'Biblioteca', 'Seguimiento']);
  });

  it('el calendario sale sin la asistencia debajo', async () => {
    storeSession({ account: coachAccount([squadSummary()]) });
    mockSquadApis();

    const { wrapper } = await render(AgendaView, '/agenda');

    expect(wrapper.find('[data-test="calendar"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="attendance"]').exists()).toBe(false);
  });

  it('la pestaña «Asistencia» enseña la de la plantilla elegida o, sin elegir, la de la primera', async () => {
    const first = squadSummary({ teamName: 'CD Vallobín' });
    const second = squadSummary({ teamName: 'Vallobín B' });
    storeSession({ account: coachAccount([first, second]) });
    mockSquadApis();

    const { wrapper, router } = await render(AgendaAttendanceView, '/agenda/asistencia');
    expect(wrapper.get('[data-test="attendance"]').attributes('data-squad')).toBe(first.id);
    expect(wrapper.find('[data-test="calendar"]').exists()).toBe(false);

    await router.replace({ name: 'agenda-attendance', query: { plantilla: second.id } });
    await flushPromises();
    expect(wrapper.get('[data-test="attendance"]').attributes('data-squad')).toBe(second.id);
  });

  it('sin plantillas, la pestaña dice dónde saldrá', async () => {
    storeSession({ account: coachAccount([]) });
    vi.spyOn(api.licensing, 'status').mockResolvedValue({ accountLicensed: true } as never);

    const { wrapper } = await render(AgendaAttendanceView, '/agenda/asistencia');

    expect(wrapper.find('[data-test="attendance"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('cuando formes parte del cuerpo técnico');
  });
});

describe('Agenda del club: la asistencia, en su pestaña', () => {
  const teams = [clubTeam({ teamName: 'CD Vallobín' }), clubTeam({ teamName: 'Vallobín B' })];
  const agenda = (): ClubAgendaDto => ({
    seasonLabel: '2026-27',
    teams: teams.map((t) => ({ teamId: t.teamId, teamName: t.teamName, teamShortName: t.teamShortName, crestUrl: null, squadId: t.squadId })),
    items: [],
  });

  function mockClubApis() {
    vi.spyOn(api.clubAgenda, 'get').mockImplementation(async () => agenda());
    vi.spyOn(api.trainings, 'catalog').mockResolvedValue({ kinds: [], exerciseTypes: [] } as never);
    vi.spyOn(api.trainings, 'exercises').mockResolvedValue([]);
    vi.spyOn(api.squads, 'get').mockResolvedValue({ players: [], leftPlayers: [], canManage: false, canSupervise: true } as unknown as SquadDetailDto);
  }

  it('el calendario sale sin la asistencia, con las pestañas arriba', async () => {
    storeSession({ account: clubAccount(teams) });
    mockClubApis();

    const { wrapper } = await render(ClubAgendaView, '/club/agenda');

    expect(wrapper.findAll('a').map((a) => a.text())).toEqual(['Calendario', 'Asistencia']);
    expect(wrapper.find('[data-test="calendar"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="attendance"]').exists()).toBe(false);
  });

  it('la pestaña «Asistencia» es la de un equipo: sin elegir, el primero, y sin «Todos»', async () => {
    storeSession({ account: clubAccount(teams) });
    mockClubApis();

    const { wrapper } = await render(ClubAgendaView, '/club/agenda?tab=asistencia');

    expect(wrapper.find('[data-test="calendar"]').exists()).toBe(false);
    expect(wrapper.get('[data-test="attendance"]').attributes('data-squad')).toBe(teams[0]!.squadId);
    expect(wrapper.text()).not.toContain('Todos');
  });

  it('el equipo elegido en el calendario pasa a la asistencia', async () => {
    storeSession({ account: clubAccount(teams) });
    mockClubApis();
    const second = teams[1]!.squadId!;

    const { wrapper } = await render(ClubAgendaView, `/club/agenda?plantilla=${second}`);

    const attendanceTab = wrapper.findAll('a').find((a) => a.text() === 'Asistencia')!;
    expect(attendanceTab.attributes('href')).toBe(`/club/agenda?plantilla=${second}&tab=asistencia`);
  });
});
