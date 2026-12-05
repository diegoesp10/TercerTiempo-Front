import type { PlannedSessionDto, SquadAgendaItemDto, SquadSummaryDto } from '@/types/api';
import { toDateKey } from '@/utils/format';

/**
 * Lo que sale en la Agenda del técnico: sus sesiones propias y, de cada plantilla de la que forma parte, sus partidos y
 * sus entrenamientos (lo mismo que la agenda de esa plantilla).
 */
export type AgendaEntry =
  | { type: 'session'; session: PlannedSessionDto }
  | { type: 'squad'; squad: SquadSummaryDto; item: SquadAgendaItemDto };

// Lo que ocupa un partido en las vistas por horas (los entrenamientos y las sesiones, lo que duran).
const MATCH_MINUTES = 105;

export const entryStart = (entry: AgendaEntry) => (entry.type === 'session' ? entry.session.startsAt : entry.item.startsAt);

export const entryMinutes = (entry: AgendaEntry) => {
  if (entry.type === 'session') return entry.session.durationMinutes;
  return entry.item.kind === 'Match' ? MATCH_MINUTES : entry.item.training!.durationMinutes;
};

export const entryEnd = (entry: AgendaEntry) => new Date(new Date(entryStart(entry)).getTime() + entryMinutes(entry) * 60_000);

export const entryKey = (entry: AgendaEntry) => {
  if (entry.type === 'session') return `s:${entry.session.id}`;
  return entry.item.kind === 'Match' ? `m:${entry.squad.id}:${entry.item.match!.id}` : `t:${entry.item.training!.id}`;
};

/** Ya pasado: la sesión ha terminado, el entrenamiento se ha hecho o el partido se ha jugado (lo dice la API). */
export const entryDone = (entry: AgendaEntry, now = Date.now()) =>
  entry.type === 'session' ? entryEnd(entry).getTime() < now : entry.item.done;

export const entryDay = (entry: AgendaEntry) => toDateKey(new Date(entryStart(entry)));

/** Todo junto y por orden; a la misma hora, primero el partido, luego el entrenamiento y luego lo propio. */
export function mergeAgenda(sessions: PlannedSessionDto[], squads: { squad: SquadSummaryDto; items: SquadAgendaItemDto[] }[]): AgendaEntry[] {
  const rank = (e: AgendaEntry) => (e.type === 'session' ? 2 : e.item.kind === 'Match' ? 0 : 1);
  return [
    ...squads.flatMap(({ squad, items }) => items.map((item) => ({ type: 'squad' as const, squad, item }))),
    ...sessions.map((session) => ({ type: 'session' as const, session })),
  ].sort((a, b) => new Date(entryStart(a)).getTime() - new Date(entryStart(b)).getTime() || rank(a) - rank(b));
}
