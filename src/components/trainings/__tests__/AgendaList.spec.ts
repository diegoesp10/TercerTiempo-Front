import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import { defineComponent } from 'vue';
import { describe, expect, it } from 'vitest';
import AgendaList from '@/components/trainings/AgendaList.vue';
import { match, team } from '@/test/factories';
import type { CallUpSummaryDto, TrainingSummaryDto } from '@/types/api';
import type { AgendaCalendarItem } from '@/types/clubAgenda';

const Page = defineComponent({ render: () => null });
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: Page },
    { path: '/plantillas/:squadId/partidos/:matchId', name: 'sheet', component: Page },
  ],
});

const home = team({ id: 'home', name: 'CD Vallobín' });
const away = team({ id: 'away', name: 'Real Titánico' });

const matchItem = (overrides: Partial<AgendaCalendarItem> = {}): AgendaCalendarItem => {
  const game = match({ id: 'match-1', matchday: 13, homeTeam: home, awayTeam: away, kickoffAt: '2099-12-13T12:00:00+01:00' });
  return { kind: 'Match', startsAt: game.kickoffAt, done: false, training: null, match: game, callUp: null, unavailable: [], ...overrides };
};

const training = (overrides: Partial<TrainingSummaryDto> = {}): TrainingSummaryDto => ({
  id: 'training-1', squadId: 'squad-1', seriesId: null, kind: 'Season', kindLabel: 'Entrenamiento', title: 'Táctico', startsAt: '2099-12-10T19:00:00+01:00',
  endsAt: '2099-12-10T20:30:00+01:00', durationMinutes: 90, location: 'Campo anexo', itemsCount: 5, plannedMinutes: 85, started: false, finished: false,
  counts: { expected: 20, willMiss: 2, attended: 0, missed: 0, injured: 1, players: 23, answered: 12, confirmed: 10, trials: 0 }, mine: null, ...overrides,
});

const callUp = (overrides: Partial<CallUpSummaryDto> = {}): CallUpSummaryDto => ({
  callUpId: 'c1', matchId: 'match-1', status: 'Published', publishedAt: '2099-12-10T10:00:00Z',
  counts: { called: 18, confirmed: 10, pending: 8, acknowledged: 0, sent: 16, seen: 12 }, mine: null, ...overrides,
});

function render(items: AgendaCalendarItem[], props: Record<string, unknown> = {}) {
  return mount(AgendaList, { props: { items, squadId: 'squad-1', teamId: 'home', ...props }, global: { plugins: [router] } });
}

describe('agenda de la plantilla en lista', () => {
  it('el partido enlaza a su convocatoria, con el rival y la jornada', () => {
    const link = render([matchItem()]).find('a');

    expect(link.attributes('href')).toBe('/plantillas/squad-1/partidos/match-1?tab=convocatoria');
    expect(link.text()).toContain('Partido · J13');
    expect(link.text()).toContain('Real Titánico');
  });

  it('el próximo partido sin convocatoria enviada se marca para quien la prepara', () => {
    const due = render([matchItem({ isNext: true, callUp: callUp({ status: 'Draft' }) })], { canManage: true });
    const club = render([matchItem({ isNext: true })], { canManage: true, readonly: true });

    expect(due.text()).toContain('Convocatoria en borrador, sin enviar');
    expect(club.text()).toContain('Convocatoria sin enviar');
  });

  it('una convocatoria enviada dice cuántos van, cuántos la han visto y cuántos faltan por firmar', () => {
    const text = render([matchItem({ callUp: callUp() })], { canManage: true }).text();

    expect(text).toContain('18 convocados');
    expect(text).toContain('12/16 vistas');
    expect(text).toContain('8 sin firmar');
  });

  it('el jugador ve si va y cómo ha respondido', () => {
    const mine = { called: false } as CallUpSummaryDto['mine'];

    expect(render([matchItem({ callUp: callUp({ mine }) })]).text()).toContain('No vas');
  });

  it('dice quién no puede jugar el partido', () => {
    const text = render([matchItem({ unavailable: [{ squadPlayerId: 'p1', playerName: 'Iván', kind: 'Suspended', reason: 'Quinta amarilla' }] })]).text();

    expect(text).toContain('No disponibles');
    expect(text).toContain('Iván (sancionado: quinta amarilla)');
  });

  it('el partido jugado lleva su resultado', () => {
    const played = matchItem({ done: true, match: match({ status: 'Played', homeTeam: home, awayTeam: away, homeGoals: 3, awayGoals: 1 }) });

    expect(render([played]).text()).toContain('3-1');
  });

  it('el entrenamiento lo abre quien usa la lista', async () => {
    const session = training();
    const wrapper = render([{ kind: 'Training', startsAt: session.startsAt, done: false, training: session, match: null, callUp: null }]);

    expect(wrapper.text()).toContain('Entrenamiento · Táctico');
    expect(wrapper.text()).toContain('5 ejercicios');
    expect(wrapper.text()).toContain('2 faltan');
    expect(wrapper.text()).toContain('1 lesionado');
    await wrapper.find('button').trigger('click');

    expect(wrapper.emitted('training')).toEqual([[session]]);
  });

  it('el jugador ve en la lista los entrenamientos a los que ya ha dicho que va', () => {
    const mine = { status: 'Expected', injured: false, respondedAt: '2099-12-09T18:00:00Z' } as TrainingSummaryDto['mine'];
    const session = training({ mine, counts: { ...training().counts, willMiss: 0, injured: 0 } });

    const text = render([{ kind: 'Training', startsAt: session.startsAt, done: false, training: session, match: null, callUp: null }], { compact: true }).text();

    expect(text).toContain('Has confirmado');
  });
});
