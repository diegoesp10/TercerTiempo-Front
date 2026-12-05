import { describe, expect, it } from 'vitest';
import { callUpClosed, callUpDueLabel, closedCallUpState, daysToGo, nextCallUpOf } from '@/components/trainings/callUpState';
import { unavailableOf, unavailableReason, unavailableSummary } from '@/components/trainings/unavailable';
import { match } from '@/test/factories';
import type { SquadAgendaItemDto, UnavailablePlayerDto } from '@/types/api';

const now = new Date('2026-12-05T12:00:00+01:00').getTime();
const at = (iso: string) => match({ kickoffAt: iso });

describe('convocatoria: cuál toca preparar', () => {
  it('el primer partido por fecha que aún no ha empezado', () => {
    const played = at('2026-11-29T17:00:00+01:00');
    const later = at('2026-12-20T17:00:00+01:00');
    const next = at('2026-12-13T12:00:00+01:00');

    expect(nextCallUpOf([played, later, next], (m) => m, now)).toBe(next);
  });

  it('los aplazados y los que ya han empezado no cuentan', () => {
    const postponed = match({ kickoffAt: '2026-12-06T17:00:00+01:00', status: 'Postponed' });
    const started = at('2026-12-05T11:00:00+01:00');

    expect(nextCallUpOf([postponed, started], (m) => m, now)).toBeNull();
  });

  it('funciona con cualquier lista que lleve el partido dentro', () => {
    const items = [{ match: at('2026-12-20T17:00:00+01:00') }, { match: at('2026-12-13T12:00:00+01:00') }];

    expect(nextCallUpOf(items, (i) => i.match, now)).toBe(items[1]);
  });

  it('se cierra al empezar el partido', () => {
    expect(callUpClosed(at('2026-12-05T12:00:00+01:00'), now)).toBe(true);
    expect(callUpClosed(at('2026-12-05T12:00:01+01:00'), now)).toBe(false);
  });

  it('dice por qué está cerrada', () => {
    expect(closedCallUpState(match({ status: 'Postponed' }), now).label).toBe('Partido aplazado');
    expect(closedCallUpState(match({ status: 'Cancelled' }), now).label).toBe('Partido cancelado');
    expect(closedCallUpState(at('2026-12-05T11:00:00+01:00'), now)).toEqual({ label: 'Partido en juego', reason: 'El partido ya ha empezado' });
    expect(closedCallUpState(at('2026-12-05T08:00:00+01:00'), now).label).toBe('Partido jugado');
    expect(closedCallUpState(match({ status: 'Played', kickoffAt: '2026-12-05T11:00:00+01:00' }), now).label).toBe('Partido jugado');
  });

  it('cuánto falta, en días del calendario', () => {
    const today = new Date(now);

    expect(daysToGo('2026-12-05T21:00:00+01:00', today)).toBe('hoy');
    expect(daysToGo('2026-12-06T00:30:00+01:00', today)).toBe('mañana');
    expect(daysToGo('2026-12-10T10:00:00+01:00', today)).toBe('dentro de 5 días');
  });

  it('el aviso del próximo partido: al club no se le pide hacerla', () => {
    expect(callUpDueLabel(null)).toBe('Convocatoria por hacer');
    expect(callUpDueLabel('Draft')).toBe('Convocatoria en borrador, sin enviar');
    expect(callUpDueLabel(undefined, true)).toBe('Convocatoria sin enviar');
  });
});

describe('quién no puede jugar', () => {
  const suspended: UnavailablePlayerDto = { squadPlayerId: 'p1', playerName: 'Iván', kind: 'Suspended', reason: 'Roja directa en la jornada 8' };
  const injured: UnavailablePlayerDto = { squadPlayerId: 'p2', playerName: 'Luis', kind: 'Injured', reason: 'Esguince de tobillo' };
  const item = (overrides: Partial<SquadAgendaItemDto>): SquadAgendaItemDto =>
    ({ kind: 'Match', startsAt: '2026-12-13T12:00:00+01:00', done: false, training: null, match: match(), callUp: null, unavailable: [suspended, injured], ...overrides });

  it('solo en los partidos que están por jugar', () => {
    expect(unavailableOf(item({}))).toEqual([suspended, injured]);
    expect(unavailableOf(item({ done: true }))).toEqual([]);
    expect(unavailableOf(item({ kind: 'Training' }))).toEqual([]);
    expect(unavailableOf(item({ unavailable: null }))).toEqual([]);
  });

  it('con el motivo de cada uno', () => {
    expect(unavailableReason(suspended)).toBe('sancionado: roja directa en la jornada 8');
    expect(unavailableReason(injured)).toBe('esguince de tobillo');
    expect(unavailableSummary([suspended, injured])).toBe('No disponibles: Iván (sancionado: roja directa en la jornada 8), Luis (esguince de tobillo)');
    expect(unavailableSummary([])).toBe('');
  });
});
