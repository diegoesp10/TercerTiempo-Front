import { describe, expect, it } from 'vitest';
import { formatWhen, openSheetDelay, sheetOpenCheck, sheetOpenCheckShort } from '@/components/sheet/sheetOpen';
import { sheetStatColumns } from '@/components/sheet/internalSheet';

// Sábado 5 de diciembre de 2026, a mediodía en España (los tests corren con TZ=Europe/Madrid).
const now = new Date('2026-12-05T12:00:00+01:00');

describe('acta oficial sin cerrar: cuándo se miró y cuándo se vuelve a mirar', () => {
  it('formatWhen dice el día como se habla', () => {
    expect(formatWhen('2026-12-05T17:30:00+01:00', now)).toBe('hoy a las 17:30');
    expect(formatWhen('2026-12-04T01:15:00+01:00', now)).toBe('ayer a la 01:15');
    expect(formatWhen('2026-12-06T09:00:00+01:00', now)).toBe('mañana a las 09:00');
    expect(formatWhen('2026-11-28T10:00:00+01:00', now)).toBe('el 28 nov a las 10:00');
  });

  it('formatWhen cuenta días del calendario, no horas', () => {
    expect(formatWhen('2026-12-05T23:59:00+01:00', new Date('2026-12-05T00:01:00+01:00'))).toBe('hoy a las 23:59');
    expect(formatWhen('2026-12-06T00:01:00+01:00', new Date('2026-12-05T23:59:00+01:00'))).toBe('mañana a las 00:01');
  });

  it('con la próxima mirada por delante, dice cuándo será', () => {
    const text = sheetOpenCheck('2026-12-05T11:00:00+01:00', '2026-12-05T17:00:00+01:00', now);

    expect(text).toBe(
      'Mirada por última vez hoy a las 11:00. La app vuelve a mirarla sola cada 6 horas hasta que el árbitro la cierre (la próxima vez, a partir de hoy a las 17:00); entonces esta marca desaparece.',
    );
  });

  it('si ya le toca, lo dice; sin saber cuándo se miró, no lo inventa', () => {
    const text = sheetOpenCheck(null, '2026-12-05T10:00:00+01:00', now);

    expect(text).toMatch(/^Ya toca volver a mirarla/);
    expect(text).not.toMatch(/Mirada por última vez/);
  });

  it('la versión corta, para la cola de descargas', () => {
    expect(sheetOpenCheckShort('2026-12-05T11:00:00+01:00', '2026-12-05T17:00:00+01:00', now)).toBe('Mirada hoy a las 11:00 · otra vez desde hoy a las 17:00');
    expect(sheetOpenCheckShort('2026-12-05T11:00:00+01:00', '2026-12-05T11:30:00+01:00', now)).toBe('Mirada hoy a las 11:00 · ya toca volver a mirarla');
    expect(sheetOpenCheckShort(null, null, now)).toBe('');
  });

  it('la página vuelve a leer la copia cuando toca, nunca antes de 2 minutos ni después de 6 horas', () => {
    const at = now.getTime();

    expect(openSheetDelay(new Date(at + 30 * 60_000).toISOString(), at)).toBe(30 * 60_000);
    expect(openSheetDelay(new Date(at + 10_000).toISOString(), at)).toBe(120_000);
    expect(openSheetDelay(new Date(at - 60_000).toISOString(), at)).toBe(120_000);
    expect(openSheetDelay(null, at)).toBe(120_000);
    expect(openSheetDelay(new Date(at + 24 * 3_600_000).toISOString(), at)).toBe(6 * 3_600_000);
  });
});

describe('columnas del acta interna', () => {
  it('son las del editor del cuerpo técnico, en su orden y sin repetir', () => {
    const keys = sheetStatColumns.map((c) => c.key);

    expect(keys).toEqual([
      'goals', 'assists', 'shots', 'shotsOnTarget', 'passesCompleted', 'passesAttempted', 'ballLosses', 'recoveries', 'clearances', 'tackles', 'interceptions', 'saves', 'fouls',
    ]);
    expect(new Set(sheetStatColumns.map((c) => c.label)).size).toBe(sheetStatColumns.length);
  });
});
