import { describe, expect, it } from 'vitest';
import type { RouteLocationNormalized } from 'vue-router';
import { fakeJwt } from '@/test/factories';
import { cycleExplanation, warnedDiscipline } from '@/utils/discipline';
import { highlightParts } from '@/utils/highlight';
import { keyColumnsFor, keyStatsFor, keyTotals, matchesOfTeam } from '@/utils/keyStats';
import { passwordChecks, passwordLooksValid, tokenEmail } from '@/utils/password';
import { safePath } from '@/utils/safePath';
import { rangeText, zoneRanges, zoneStyle } from '@/utils/zones';

describe('contraseñas', () => {
  it('avisa de cada requisito mientras se escribe', () => {
    const checks = passwordChecks('abc');

    expect(checks.map((c) => c.ok)).toEqual([false, false, false, false, false]);
    expect(passwordLooksValid('Vallobín-2026!x')).toBe(true);
  });

  it('no puede llevar el email ni repetir una letra cuatro veces', () => {
    expect(passwordLooksValid('Diego.Espina-77', 'diego.espina@correo.es')).toBe(false);
    expect(passwordLooksValid('Pássword-Espína-1', 'espina@correo.es')).toBe(false);
    expect(passwordLooksValid('Aaaa-bbbb-1234', null)).toBe(false);
    // Un usuario de menos de cuatro letras no cuenta.
    expect(passwordChecks('Vallobín-2026!x', 'ab@correo.es')).toHaveLength(5);
  });

  it('saca el email del token de la sesión', () => {
    expect(tokenEmail(fakeJwt({ email: 'pepe@club.es' }))).toBe('pepe@club.es');
    expect(tokenEmail(fakeJwt())).toBeNull();
    expect(tokenEmail('no-es-un-jwt')).toBeNull();
    expect(tokenEmail(null)).toBeNull();
  });
});

describe('buscador: palabras marcadas', () => {
  it('marca por el comienzo de cada palabra, sin tildes ni mayúsculas', () => {
    expect(highlightParts('Real Titánico', ['tit'])).toEqual([{ text: 'Real ', match: false }, { text: 'Tit', match: true }, { text: 'ánico', match: false }]);
    expect(highlightParts('Club Atlético Ástur', ['ast'])).toEqual([{ text: 'Club Atlético ', match: false }, { text: 'Ást', match: true }, { text: 'ur', match: false }]);
  });

  it('no marca a mitad de palabra; sin términos, el texto tal cual', () => {
    expect(highlightParts('Vallobín', ['llo'])).toEqual([{ text: 'Vallobín', match: false }]);
    expect(highlightParts('Vallobín', [])).toEqual([{ text: 'Vallobín', match: false }]);
  });
});

describe('sanciones', () => {
  it('apercibido en la convocatoria, con la marca de la plantilla', () => {
    expect(warnedDiscipline({ warned: true, cycleYellows: 4 })).toEqual({ cycleYellows: 4, suspension: null, warned: true });
    expect(warnedDiscipline({ warned: false, cycleYellows: 2 })).toBeNull();
  });

  it('explica de dónde salen las amarillas del ciclo', () => {
    expect(cycleExplanation({ squadPlayerId: 'p', inCycle: 0, cycleMatchdays: [], completedAt: [], secondYellowMatchdays: [] })).toBe('Ninguna amarilla en el ciclo.');
    expect(cycleExplanation({ squadPlayerId: 'p', inCycle: 3, cycleMatchdays: [2, 5, 5, 7], completedAt: [9], secondYellowMatchdays: [4] })).toBe(
      '3 amarillas en el ciclo: jornadas 2, 5 y 7. Las 2 de la doble amarilla de la jornada 4 no cuentan. Ya cumplió ciclo en la jornada 9 y desde ahí se empieza de cero.',
    );
  });
});

describe('dato clave de cada puesto', () => {
  it('portero, paradas; delantero, tiros a puerta y asistencias; sin puesto, asistencias', () => {
    expect(keyStatsFor('Goalkeeper').map((s) => s.key)).toEqual(['saves']);
    expect(keyStatsFor('Forward').map((s) => s.key)).toEqual(['shots', 'assists']);
    expect(keyStatsFor(null).map((s) => s.key)).toEqual(['assists']);
    expect(keyColumnsFor('Defender').withAssists).toBe(true);
    expect(keyColumnsFor('Midfielder').withAssists).toBe(false);
  });

  it('«7/10» de pases o de partidos', () => {
    const totals = keyTotals({ passesCompleted: 7, passesAttempted: 10, shots: null });
    const passes = keyStatsFor('Midfielder')[0]!;

    expect(totals.shots).toBe(0);
    expect(passes.value(totals)).toBe('7/10');
    expect(passes.value(keyTotals({ passesCompleted: 3 }))).toBe('3');
    expect(matchesOfTeam(7, 10)).toEqual({ value: '7/10', title: 'Ha jugado 7 de los 10 partidos que lleva su equipo' });
    expect(matchesOfTeam(7, null)).toEqual({ value: '7' });
  });
});

describe('plazas de la clasificación', () => {
  const places = [
    { position: 3, kind: 'Promotion', label: 'Promoción', color: '#ffcc00' },
    { position: 1, kind: 'Champion', label: 'Ascenso', color: '#008000' },
    { position: 2, kind: 'Promotion', label: 'Promoción', color: '#ffcc00' },
    { position: 18, kind: 'Relegation', label: 'Descenso', color: '#cc0000' },
  ] as never;

  it('agrupa los puestos seguidos con la misma plaza', () => {
    const ranges = zoneRanges(places);

    expect(ranges.map((r) => [r.label, rangeText(r)])).toEqual([['Ascenso', '1.º'], ['Promoción', '2.º–3.º'], ['Descenso', '18.º']]);
    expect(zoneRanges(null)).toEqual([]);
  });

  it('pinta la casilla con el color de su plaza y el texto que se lee encima', () => {
    expect(zoneStyle(places, 2)).toEqual({ backgroundColor: '#ffcc00', color: '#000000' });
    expect(zoneStyle(places, 18)).toEqual({ backgroundColor: '#cc0000', color: '#ffffff' });
    expect(zoneStyle(places, 10)).toBeUndefined();
  });
});

describe('ruta para la analítica', () => {
  it('tapa los códigos de un solo uso y quita la query', () => {
    const route = (path: string, params: Record<string, string>) => ({ path, params }) as unknown as RouteLocationNormalized;

    expect(safePath(route('/invitacion/ABC-123', { code: 'ABC-123' }))).toBe('/invitacion/…');
    expect(safePath(route('/pase/c%C3%B3digo', { code: 'código' }))).toBe('/pase/…');
    expect(safePath(route('/partidos/m1', { matchId: 'm1' }))).toBe('/partidos/m1');
  });
});
