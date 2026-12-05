import { describe, expect, it } from 'vitest';
import { resultText, scoreOf } from '@/components/matches/matchResult';
import { match, team } from '@/test/factories';
import {
  formatDayHeading,
  formatDaysUntil,
  formatPrice,
  formatScore,
  formatStorage,
  formatVideoClock,
  formatViews,
  groupByLevel,
  injuredLabel,
  levelLabel,
  localDayKey,
  matchDisplayStatus,
  nextMatchOf,
  officialStaffLabel,
  opponentLabel,
  outcomeFor,
} from '@/utils/format';
import type { CompetitionDto } from '@/types/api';

const now = new Date('2026-12-05T12:00:00+01:00');
const home = team({ id: 'home', name: 'CD Vallobín' });
const away = team({ id: 'away', name: 'Real Titánico' });

describe('partidos', () => {
  it('el resultado desde el punto de vista de cada equipo', () => {
    const played = match({ status: 'Played', homeTeam: home, awayTeam: away, homeGoals: 2, awayGoals: 1 });

    expect(outcomeFor(played, 'home')).toBe('win');
    expect(outcomeFor(played, 'away')).toBe('loss');
    expect(outcomeFor({ ...played, awayGoals: 2 }, 'away')).toBe('draw');
    expect(outcomeFor({ ...played, status: 'Scheduled' }, 'home')).toBeNull();
    expect(resultText(played, 'home')).toBe('Victoria 2-1');
    expect(resultText(played, 'away')).toBe('Derrota 2-1');
    expect(scoreOf({ ...played, homeGoals: null })).toBeNull();
    expect(opponentLabel(played, 'home')).toBe('vs Real Titánico');
    expect(opponentLabel(played, 'away')).toBe('vs CD Vallobín');
  });

  it('un partido cuya hora ya pasó está «Sin resultado», no pendiente', () => {
    const at = now.getTime();

    expect(matchDisplayStatus(match({ status: 'Scheduled', kickoffAt: '2026-12-05T11:00:00+01:00' }), at)).toBe('AwaitingResult');
    expect(matchDisplayStatus(match({ status: 'Scheduled', kickoffAt: '2026-12-06T11:00:00+01:00' }), at)).toBe('Scheduled');
    expect(matchDisplayStatus(match({ status: 'InProgress', kickoffAt: '2026-12-05T10:00:00+01:00' }), at)).toBe('InProgress');
    expect(matchDisplayStatus(match({ status: 'InProgress', kickoffAt: '2026-12-05T08:00:00+01:00' }), at)).toBe('AwaitingResult');
  });

  it('el siguiente partido es el más próximo por fecha que no se ha jugado', () => {
    const future = match({ kickoffAt: '2099-01-02T12:00:00Z' });
    const sooner = match({ kickoffAt: '2099-01-01T12:00:00Z' });
    const postponed = match({ kickoffAt: '2098-12-01T12:00:00Z', status: 'Postponed' });

    expect(nextMatchOf([future, postponed, sooner], (m) => m)).toBe(sooner);
  });
});

describe('fechas', () => {
  it('días que faltan, cabecera del día y clave local', () => {
    expect(formatDaysUntil('2026-12-05T22:00:00+01:00', now)).toBe('Hoy');
    expect(formatDaysUntil('2026-12-06T00:10:00+01:00', now)).toBe('Mañana');
    expect(formatDaysUntil('2026-12-10T00:10:00+01:00', now)).toBe('Dentro de 5 días');
    expect(formatDayHeading('2026-10-17T16:00:00+02:00')).toBe('Sábado, 17 de octubre');
    // Las 23:30 del sábado en UTC ya son domingo en España.
    expect(localDayKey('2026-12-05T23:30:00Z')).toBe('2026-12-06');
  });

  it('lesionado: días de baja y vuelta prevista', () => {
    expect(injuredLabel({ daysOut: 0, expectedReturnOn: null })).toBe('Lesionado · desde hoy');
    expect(injuredLabel({ daysOut: 12, expectedReturnOn: '2026-11-30' })).toBe('Lesionado · 12 días · hasta 30 nov 2026');
    expect(injuredLabel({ expectedReturnOn: null })).toBe('Lesionado');
  });
});

describe('cifras', () => {
  it('espacio de vídeo en GB de 1000 MB, como la licencia', () => {
    expect(formatStorage(350e6)).toBe('350 MB');
    expect(formatStorage(1)).toBe('1 MB');
    expect(formatStorage(2.5e9)).toBe('2,5 GB');
    expect(formatStorage(123.4e9)).toBe('123 GB');
  });

  it('precios, notas, visualizaciones y reloj del vídeo', () => {
    expect(formatPrice(9_900).replace(/\s/g, ' ')).toBe('99 €');
    expect(formatPrice(990).replace(/\s/g, ' ')).toBe('9,90 €');
    expect(formatScore(7.46)).toBe('7,5');
    expect(formatScore(null)).toBe('—');
    expect(formatViews(0)).toBe('Sin visualizaciones');
    expect(formatViews(1)).toBe('1 visualización');
    expect(formatViews(1_200)).toBe('1200 visualizaciones');
    expect(formatVideoClock(206)).toBe('03:26');
    expect(formatVideoClock(3_695)).toBe('1:01:35');
  });
});

describe('actas oficiales y competiciones', () => {
  it('quita las abreviaturas de la federación en el cuerpo técnico', () => {
    expect(officialStaffLabel('AssistantCoach', '2ºEntrenador')).toBe('Segundo entrenador');
    expect(officialStaffLabel('AssistantCoach', 'ENTRENADOR EN PRÁCTICAS')).toBe('Entrenador en prácticas');
    expect(officialStaffLabel('Other', 'UTILLERO')).toBe('Utillero');
    expect(officialStaffLabel('FieldDelegate', 'DEL. Campo')).toBe('Delegado de campo');
  });

  it('agrupa las ligas por nivel, en su orden y sin fútbol base', () => {
    const c = (id: string, level: CompetitionDto['level'], sortOrder: number) => ({ id, level, sortOrder }) as CompetitionDto;
    const groups = groupByLevel([c('reg-b', 'Regional', 2), c('base', 'Youth', 1), c('nac', 'National', 1), c('reg-a', 'Regional', 1)]);

    expect(groups.map((g) => [g.level, g.competitions.map((x) => x.id)])).toEqual([['National', ['nac']], ['Regional', ['reg-a', 'reg-b']]]);
    expect(levelLabel('Regional', 'Asturias')).toBe('Regional · Asturias');
    expect(levelLabel('National', 'Asturias')).toBe('Nacional');
  });
});
