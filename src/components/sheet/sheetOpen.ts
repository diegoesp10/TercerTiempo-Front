// El acta oficial sin cerrar por el árbitro: la federación ya ha publicado las alineaciones, pero faltan los goles, los
// cambios y las tarjetas. Los mismos textos en cada sitio donde sale la marca (SheetOpenBadge y el aviso del acta).

export const sheetOpenLabel = 'Acta sin cerrar por el árbitro';
export const sheetOpenShortLabel = 'Acta sin cerrar';
export const sheetOpenHint =
  'La federación ya ha publicado las alineaciones, pero el árbitro aún no ha cerrado el acta: faltan los goles, los cambios y las tarjetas. La app vuelve a mirarla sola hasta que se cierra.';

const time = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });
const dayMonth = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** «hoy a las 17:30», «ayer a la 01:15», «mañana a las 09:00» o «el 28 nov a las 10:00». */
export function formatWhen(iso: string, now = new Date()): string {
  const at = new Date(iso);
  const days = Math.round((startOfDay(at) - startOfDay(now)) / 86_400_000);
  const clock = `${at.getHours() === 1 ? 'a la' : 'a las'} ${time.format(at)}`;
  if (days === 0) return `hoy ${clock}`;
  if (days === -1) return `ayer ${clock}`;
  if (days === 1) return `mañana ${clock}`;
  return `el ${dayMonth.format(at).replace('.', '')} ${clock}`;
}

/** Cuándo se miró el acta por última vez y cuándo la vuelve a mirar la app (cada 6 horas mientras siga sin cerrar). */
export function sheetOpenCheck(checkedAt: string | null | undefined, nextCheckAt: string | null | undefined, now = new Date()): string {
  const checked = checkedAt ? `Mirada por última vez ${formatWhen(checkedAt, now)}. ` : '';
  if (nextCheckAt && new Date(nextCheckAt).getTime() > now.getTime()) {
    return `${checked}La app vuelve a mirarla sola cada 6 horas hasta que el árbitro la cierre (la próxima vez, a partir de ${formatWhen(nextCheckAt, now)}); entonces esta marca desaparece.`;
  }
  return `${checked}Ya toca volver a mirarla: la app lo hará sola en cuanto le llegue el turno en la cola de descargas. Cuando el árbitro la cierre, esta marca desaparece.`;
}

/** Lo mismo en corto, para la cola de descargas: «Mirada hoy a las 17:30 · otra vez desde hoy a las 23:30». */
export function sheetOpenCheckShort(checkedAt: string | null | undefined, nextCheckAt: string | null | undefined, now = new Date()): string {
  const parts: string[] = [];
  if (checkedAt) parts.push(`Mirada ${formatWhen(checkedAt, now)}`);
  if (nextCheckAt) parts.push(new Date(nextCheckAt).getTime() > now.getTime() ? `otra vez desde ${formatWhen(nextCheckAt, now)}` : 'ya toca volver a mirarla');
  return parts.join(' · ');
}

// Mientras el acta siga sin cerrar, la página vuelve a leer la copia guardada (nunca fuerza una descarga): a la hora en
// que toca mirarla otra vez y, desde entonces, cada 2 minutos, para quitar la marca en cuanto se cierre.
const OPEN_POLL_MS = 120_000;
const OPEN_POLL_MAX_MS = 6 * 3_600_000;
export const openSheetPolls = 90;
export function openSheetDelay(nextCheckAt: string | null | undefined, now = Date.now()): number {
  const due = nextCheckAt ? new Date(nextCheckAt).getTime() - now : 0;
  return Math.min(Math.max(due, OPEN_POLL_MS), OPEN_POLL_MAX_MS);
}
