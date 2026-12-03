import type { MatchDto, StaffRole } from '@/types/api';

// --- Cambio de horario de un partido (entre el club y los técnicos con licencia de los dos equipos) ---

/**
 * Negotiating: los dos equipos se mandan propuestas y mensajes. Agreed: uno aceptó la última propuesta del otro; falta
 * que la federación lo cambie en el calendario. Applied: el calendario de la liga ya tiene la hora acordada. Declined /
 * Withdrawn: cerrada sin acuerdo (la rechazó el otro equipo / la retiró quien la pidió). Cancelled: acuerdo anulado antes
 * de aplicarse. Expired: el partido empezó, se jugó o se canceló (o pasó la hora acordada) sin aplicarse.
 */
export type RescheduleStatus = 'Negotiating' | 'Agreed' | 'Applied' | 'Declined' | 'Withdrawn' | 'Cancelled' | 'Expired';

export type RescheduleEntryKind =
  | 'Proposal'
  | 'Message'
  | 'Accepted'
  | 'Declined'
  | 'Withdrawn'
  | 'Cancelled'
  | 'SentToFederation'
  | 'MarkedSent'
  | 'Applied'
  | 'Expired';

export interface RescheduleEntryDto {
  id: string;
  kind: RescheduleEntryKind;
  /** Equipo en cuyo nombre se escribió; null en lo que pasa solo (que el calendario lo recoja, que caduque). */
  teamId: string | null;
  authorName: string | null;
  /** La escribió la cuenta del club (si no, un técnico con su función). */
  authorIsClub: boolean;
  authorRole: StaffRole | null;
  /** La fecha y hora propuesta, aceptada o la que publicó el calendario. */
  kickoffAt: string | null;
  /** El motivo o el mensaje; en SentToFederation, la dirección a la que salió. */
  text: string | null;
  createdAt: string;
  /** La escribió el equipo de quien mira. */
  mine: boolean;
}

export interface MatchRescheduleDto {
  id: string;
  matchId: string;
  /** Al día con el calendario de la liga. */
  status: RescheduleStatus;
  requestedByTeamId: string;
  requestedByTeamName: string;
  respondingTeamId: string;
  respondingTeamName: string;
  /** La fecha que tenía el partido al pedir el cambio. */
  originalKickoffAt: string;
  agreedKickoffAt: string | null;
  agreedAt: string | null;
  /** Cuándo salió hacia la federación (por correo de la app o presentado a mano por un club). */
  federationSentAt: string | null;
  /** La dirección a la que la app lo mandó; null si un club lo presentó a mano. */
  federationSentTo: string | null;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  /** La propuesta que está sobre la mesa mientras se negocia (la última). */
  currentProposal: RescheduleEntryDto | null;
  awaitingTeamId: string | null;
  /** Le toca contestar al equipo de quien mira. */
  awaitingMe: boolean;
  entries: RescheduleEntryDto[];
  canPropose: boolean;
  canAccept: boolean;
  /** Cerrar sin acuerdo: retirarla (si la pidió su equipo) o rechazarla. */
  canEnd: boolean;
  /** Anular el acuerdo antes de que la federación lo aplique. */
  canCancel: boolean;
  canMessage: boolean;
  /** Mandar ahora el acuerdo por correo a la federación. */
  canSend: boolean;
  /** Dejar apuntado que el club lo ha presentado él en la federación. */
  canMarkPresented: boolean;
}

export interface MatchRescheduleViewDto {
  matchId: string;
  match: MatchDto;
  competitionName: string | null;
  /** El equipo en cuyo nombre actúa quien mira; null para el administrador. */
  myTeamId: string | null;
  myTeamName: string | null;
  canRequest: boolean;
  /** Por qué no puede abrir una (código y texto), si no puede y no es porque ya haya una abierta. */
  cannotRequestCode: string | null;
  cannotRequestMessage: string | null;
  /** La liga tiene correo de la federación: el acuerdo sale solo al aceptarlo. */
  federationConfigured: boolean;
  /** A quién va el acuerdo en la federación, si está configurado. */
  federationName: string | null;
  /** La solicitud abierta (en negociación o con acuerdo sin aplicar). */
  active: MatchRescheduleDto | null;
  /** Las anteriores, de la más reciente a la más antigua. */
  past: MatchRescheduleDto[];
  stamp: string;
}

export interface RescheduleSummaryDto {
  id: string;
  match: MatchDto;
  myTeamId: string;
  otherTeamName: string;
  status: RescheduleStatus;
  /** Le toca contestar al equipo de quien mira. */
  awaitingMe: boolean;
  proposedKickoffAt: string | null;
  agreedKickoffAt: string | null;
  federationSentAt: string | null;
  updatedAt: string;
}

export interface MyReschedulesDto {
  /** Las abiertas y las cerradas en los últimos días, de la más reciente a la más antigua. */
  items: RescheduleSummaryDto[];
  /** Cuántas esperan respuesta del equipo de quien mira. */
  awaitingMe: number;
}

export interface FederationContactDto {
  territoryId: string;
  territoryName: string;
  email: string | null;
  name: string | null;
  updatedAt: string | null;
}
