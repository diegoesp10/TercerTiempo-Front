import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';
import { describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { match, playerAccount, playerSquad, storeSession } from '@/test/factories';
import type { CallUpEntryDto, MyCallUpDto } from '@/types/api';
import MyCallUpsView from '@/views/player/MyCallUpsView.vue';
import PlayerAgendaLayoutView from '@/views/player/PlayerAgendaLayoutView.vue';
import PlayerAgendaView from '@/views/player/PlayerAgendaView.vue';

// El calendario, de mentira: lo que se prueba es qué sale en cada pestaña de la agenda del jugador.
vi.mock('@/components/trainings/SquadAgendaBoard.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return { __esModule: true, default: defineComponent({ setup: () => () => h('div', { 'data-test': 'calendar' }) }) };
});

const Page = defineComponent({ render: () => null });

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Page },
      { path: '/invitacion', name: 'invite', component: Page },
      {
        path: '/mi-agenda',
        component: PlayerAgendaLayoutView,
        children: [
          { path: '', name: 'player-agenda', component: PlayerAgendaView },
          { path: 'convocatorias', name: 'my-callups', component: MyCallUpsView },
        ],
      },
      { path: '/plantillas/:squadId/partidos/:matchId', name: 'sheet', component: Page },
      { path: '/equipos/:teamId', name: 'team', component: Page },
    ],
  });
}

async function render(at: string) {
  const router = makeRouter();
  await router.push(at);
  const wrapper = mount(RouterView, { global: { plugins: [router] } });
  await flushPromises();
  await flushPromises();
  return { wrapper, router };
}

// El número de la pestaña (las que faltan por contestar): null si no lleva.
const countOf = (tab: ReturnType<ReturnType<typeof mount>['find']>) => tab.find('span.rounded-full').exists() ? tab.find('span.rounded-full').text() : null;

function callUp(overrides: Partial<MyCallUpDto> = {}, mine: Partial<CallUpEntryDto> = {}): MyCallUpDto {
  const squad = playerSquad();
  return {
    callUpId: crypto.randomUUID(),
    squadId: squad.squadId,
    teamName: squad.teamName,
    match: match({ matchday: 13 }),
    meetAt: null,
    meetGround: null,
    meetPlace: null,
    notes: null,
    publishedAt: new Date().toISOString(),
    closed: false,
    mine: {
      id: crypto.randomUUID(),
      squadPlayerId: squad.squadPlayerId,
      playerName: 'Diego Espina',
      shirtNumber: null,
      linked: true,
      called: true,
      response: 'Pending',
      respondedAt: null,
      sentAt: new Date().toISOString(),
      seenAt: new Date().toISOString(),
      injured: false,
      injury: null,
      suspended: false,
      suspension: null,
      ...mine,
    } as CallUpEntryDto,
    ...overrides,
  };
}

describe('Agenda del jugador: calendario y «Mis convocatorias», en pestañas', () => {
  it('arriba salen «Calendario» y «Mis convocatorias», con las que faltan por contestar', async () => {
    storeSession({ account: playerAccount() });
    vi.spyOn(api.trainings, 'myCallUps').mockResolvedValue([callUp(), callUp({}, { called: false, response: 'Acknowledged' })]);

    const { wrapper } = await render('/mi-agenda');

    const tabs = wrapper.findAll('a');
    expect(tabs).toHaveLength(2);
    expect(tabs[0]!.text()).toBe('Calendario');
    expect(tabs[1]!.text()).toContain('Mis convocatorias');
    expect(countOf(tabs[1]!)).toBe('1');
    expect(tabs[1]!.attributes('href')).toBe('/mi-agenda/convocatorias');
    expect(wrapper.find('[data-test="calendar"]').exists()).toBe(true);
  });

  it('«Mis convocatorias» son solo de partidos: ningún entrenamiento', async () => {
    storeSession({ account: playerAccount() });
    vi.spyOn(api.trainings, 'myCallUps').mockResolvedValue([callUp()]);
    vi.spyOn(api.trainings, 'markCallUpSeen').mockResolvedValue(undefined as never);
    const trainings = vi.spyOn(api.trainings, 'mine');

    const { wrapper } = await render('/mi-agenda/convocatorias');

    expect(wrapper.find('[data-test="calendar"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Vas convocado');
    expect(wrapper.text()).toContain('Firmar la convocatoria');
    expect(wrapper.text()).not.toContain('Próximos entrenamientos');
    expect(wrapper.text()).not.toContain('No podré ir');
    expect(trainings).not.toHaveBeenCalled();
  });

  it('al firmar, la pestaña deja de contarla', async () => {
    storeSession({ account: playerAccount() });
    const pending = callUp();
    const list = vi.spyOn(api.trainings, 'myCallUps').mockResolvedValueOnce([pending]).mockResolvedValue([{ ...pending, mine: { ...pending.mine, response: 'Confirmed' } }]);
    vi.spyOn(api.trainings, 'markCallUpSeen').mockResolvedValue(undefined as never);
    const respond = vi.spyOn(api.trainings, 'respondCallUp').mockResolvedValue(undefined as never);

    const { wrapper } = await render('/mi-agenda/convocatorias');
    expect(countOf(wrapper.findAll('a')[1]!)).toBe('1');

    await wrapper.findAll('button').find((b) => b.text().includes('Firmar la convocatoria'))!.trigger('click');
    await flushPromises();

    expect(respond).toHaveBeenCalledWith(pending.callUpId, 'Confirmed');
    expect(list).toHaveBeenCalledTimes(2);
    expect(countOf(wrapper.findAll('a')[1]!)).toBeNull();
  });

  it('sin plantilla no hay pestañas: dice cómo vincularse', async () => {
    storeSession({ account: playerAccount(null) });
    const list = vi.spyOn(api.trainings, 'myCallUps');

    const { wrapper } = await render('/mi-agenda/convocatorias');

    expect(wrapper.text()).toContain('Vincúlate con el código de tu cuerpo técnico');
    expect(wrapper.text()).not.toContain('Mis convocatorias');
    expect(list).not.toHaveBeenCalled();
  });
});
