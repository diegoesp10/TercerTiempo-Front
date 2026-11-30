import type { MatchStatus, Position, RosterEntryStatsDto, ShirtNumberUsageDto, TeamRefDto } from './api';
import type { ExerciseDto, TrainingItemDto, TrainingItemInput, TrainingKind } from './trainings';

// --- Herramientas propias de las cuentas de jugador y de entrenador, con club o sin él ---

/** Se sigue a un equipo o a un jugador (por su ficha en la plantilla publicada de su equipo). */
export type FollowKind = 'Team' | 'Player';

/** Partido del equipo seguido, visto desde ese equipo. */
export interface FollowedMatchDto {
  matchId: string;
  matchday: number;
  kickoffAt: string;
  status: MatchStatus;
  /** El equipo seguido juega en casa. */
  home: boolean;
  opponent: TeamRefDto;
  goalsFor: number | null;
  goalsAgainst: number | null;
  /** W, D o L para el equipo seguido; null sin resultado. */
  outcome: 'W' | 'D' | 'L' | null;
}

/** El equipo seguido (o el del jugador seguido) en la temporada que se está viendo: lo mismo que su ficha pública. */
export interface FollowedTeamDto {
  id: string;
  name: string;
  shortName: string;
  crestUrl: string | null;
  competitionName: string | null;
  seasonLabel: string | null;
  /** Puesto en la clasificación oficial; null si aún no la hay. */
  position: number | null;
  played: number | null;
  points: number | null;
  /** El que se está jugando o el próximo programado. */
  nextMatch: FollowedMatchDto | null;
  /** El último con resultado. */
  lastMatch: FollowedMatchDto | null;
}

/** El jugador seguido: su ficha con los números de su temporada según las actas oficiales. */
export interface FollowedPlayerDto {
  rosterEntryId: string;
  fullName: string;
  position: Position | null;
  seasonLabel: string | null;
  stats: RosterEntryStatsDto | null;
  /** Dorsales que ha llevado según las actas, del más usado al menos: la ficha no tiene dorsal fijo. */
  shirtNumbers: ShirtNumberUsageDto[];
}

export interface FollowDto {
  id: string;
  kind: FollowKind;
  /** Nota privada: solo la ve quien sigue. */
  note: string | null;
  createdAt: string;
  updatedAt: string;
  team: FollowedTeamDto;
  /** Solo al seguir a un jugador; null si su club lo ha retirado de la plantilla publicada (withdrawn). */
  player: FollowedPlayerDto | null;
  /** Se seguía a un jugador que su club ha retirado: ya no se enseña nada de él. */
  withdrawn: boolean;
}

export interface FollowRefDto {
  id: string;
  kind: FollowKind;
  teamId: string;
  rosterEntryId: string | null;
}

/** Para los botones «Seguir»: si la cuenta puede seguir y a quién sigue ya. */
export interface FollowTargetsDto {
  canFollow: boolean;
  max: number;
  follows: FollowRefDto[];
}

export interface FollowRequest {
  kind: FollowKind;
  teamId: string | null;
  rosterEntryId: string | null;
  note: string | null;
}

/** Copia de ejercicios entre la biblioteca propia del entrenador y la de una plantilla de cuyo cuerpo técnico forma parte. */
export interface ExerciseCopyRequest {
  squadId: string;
  exerciseIds: string[];
}

export interface ExercisesCopiedDto {
  copied: number;
  /** Los que ya estaban en la de destino (mismo nombre y tipo): no se repiten. */
  skipped: number;
  /** La biblioteca de destino, ya con las copias. */
  library: ExerciseDto[];
}

/** Sesión planificada por el entrenador: sin plantilla, sin jugadores y sin asistencia. */
export interface PlannedSessionDto {
  id: string;
  kind: TrainingKind;
  kindLabel: string;
  title: string;
  startsAt: string;
  /** Con ejercicios, lo que suman. */
  durationMinutes: number;
  location: string | null;
  notes: string | null;
  items: TrainingItemDto[];
  updatedAt: string;
}

export interface PlannedSessionRequest {
  kind: TrainingKind;
  title: string | null;
  startsAt: string;
  durationMinutes: number;
  location: string | null;
  notes: string | null;
  /** Solo al crear: los ejercicios, en orden. */
  items: TrainingItemInput[] | null;
}
