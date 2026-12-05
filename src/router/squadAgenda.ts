import type { RouteLocationNamedRaw } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

/**
 * Dónde está la agenda de una plantilla para quien mira. Desde el 01-12-2026 ya no es una pestaña de la plantilla: cada
 * cuenta tiene una sola agenda, la de la cabecera, y la de cada plantilla está dentro con esa plantilla elegida
 * (`?plantilla=`): el técnico de su cuerpo técnico, en su Agenda; el club, en la agenda de todos sus equipos. El jugador
 * tiene la de su plantilla, sin elegir nada. Con `sessionId`, ese entrenamiento abierto (`?sesion=`). null si quien mira
 * no tiene la agenda de esa plantilla en la de su cuenta: el administrador, sin cuenta, la consulta en la dirección de la
 * antigua pestaña (ver el router); cualquier otro no la ve.
 */
export function squadAgendaLocation(squadId: string, sessionId?: string | null): RouteLocationNamedRaw | null {
  const auth = useAuthStore();
  const session = sessionId ? { sesion: sessionId } : {};
  const query = { plantilla: squadId, ...session };
  if (auth.isCoach && auth.isStaffOf(squadId)) return { name: 'agenda', query };
  if (auth.isClub && auth.club?.teams.some((t) => t.squadId === squadId)) return { name: 'club-agenda', query };
  if (auth.isPlayer && auth.playerSquad?.squadId === squadId) return { name: 'player-agenda', query: session };
  return null;
}
