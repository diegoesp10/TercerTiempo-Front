import { http } from './http';
import type { MatchRescheduleViewDto, MyReschedulesDto } from '@/types/reschedules';

const base = (matchId: string) => `/api/matches/${matchId}/reschedule`;
const action = (matchId: string, rescheduleId: string, path: string) => `${base(matchId)}/${rescheduleId}/${path}`;

/**
 * Cambio de horario de un partido: lo piden, negocian, aceptan y mandan a la federación la cuenta del club o un técnico
 * con licencia de uno de los dos equipos (el administrador solo lo lee). Cada acción devuelve la vista entera al día.
 */
export const reschedulesApi = {
  /** silent: la recarga en directo, sin encender la barra de carga. */
  get: (matchId: string, silent = false) => http<MatchRescheduleViewDto>(base(matchId), { silent }),
  /** Huella barata de lo que se ve: si cambia, se vuelve a pedir entero. */
  stamp: (matchId: string) => http<{ stamp: string }>(`${base(matchId)}/stamp`, { silent: true }),
  /** Las abiertas y las cerradas en los últimos días de los equipos de quien mira (club o técnico). */
  mine: (silent = false) => http<MyReschedulesDto>('/api/reschedules/mine', { silent }),
  open: (matchId: string, kickoffAt: string, message: string | null) =>
    http<MatchRescheduleViewDto>(base(matchId), { method: 'POST', body: { kickoffAt, message } }),
  propose: (matchId: string, rescheduleId: string, kickoffAt: string, message: string | null) =>
    http<MatchRescheduleViewDto>(action(matchId, rescheduleId, 'proposals'), { method: 'POST', body: { kickoffAt, message } }),
  accept: (matchId: string, rescheduleId: string, proposalId: string) =>
    http<MatchRescheduleViewDto>(action(matchId, rescheduleId, 'accept'), { method: 'POST', body: { proposalId, confirmed: true } }),
  /** Cerrar sin acuerdo: la retira quien la pidió o la rechaza el otro equipo. */
  end: (matchId: string, rescheduleId: string, message: string | null) =>
    http<MatchRescheduleViewDto>(action(matchId, rescheduleId, 'end'), { method: 'POST', body: { message } }),
  cancel: (matchId: string, rescheduleId: string, message: string | null) =>
    http<MatchRescheduleViewDto>(action(matchId, rescheduleId, 'cancel'), { method: 'POST', body: { message, confirmed: true } }),
  say: (matchId: string, rescheduleId: string, text: string) =>
    http<MatchRescheduleViewDto>(action(matchId, rescheduleId, 'messages'), { method: 'POST', body: { text } }),
  send: (matchId: string, rescheduleId: string) =>
    http<MatchRescheduleViewDto>(action(matchId, rescheduleId, 'send'), { method: 'POST' }),
  presented: (matchId: string, rescheduleId: string) =>
    http<MatchRescheduleViewDto>(action(matchId, rescheduleId, 'presented'), { method: 'POST' }),
};
