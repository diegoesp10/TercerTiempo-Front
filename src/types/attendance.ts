import type { MatchDto } from './api';

/** Un tipo de entrada vendido en un partido: general, socios, invitaciones... con su precio en céntimos. */
export interface TicketSaleDto {
  name: string;
  priceCents: number;
  sold: number;
  amountCents: number;
}

/** La taquilla de un partido de uno de los equipos del club (apuntada o todavía no). */
export interface MatchAttendanceDto {
  matchId: string;
  teamId: string;
  teamName: string;
  match: MatchDto;
  /** El equipo del club juega en casa: es su taquilla. */
  isHome: boolean;
  /** El partido ya ha empezado: se puede apuntar su taquilla. */
  started: boolean;
  recorded: boolean;
  /** Personas que vinieron (con o sin entrada); null si no se ha apuntado. */
  spectators: number | null;
  ticketsSold: number;
  revenueCents: number;
  tickets: TicketSaleDto[];
  notes: string | null;
  updatedAt: string | null;
}

export interface ClubAttendanceTeamDto {
  teamId: string;
  teamName: string;
  crestUrl: string | null;
}

/** La taquilla de los partidos de los equipos del club en la temporada que se está viendo. Solo la ve la cuenta de club. */
export interface ClubAttendanceDto {
  seasonLabel: string | null;
  currency: string;
  teams: ClubAttendanceTeamDto[];
  /** Del más reciente al más antiguo, sin los cancelados. */
  matches: MatchAttendanceDto[];
  /** Tipos de entrada y precios de la última taquilla apuntada, para proponerlos en la siguiente. */
  lastTickets: TicketSaleDto[];
}

export interface TicketSaleInput {
  name: string;
  priceCents: number;
  sold: number;
}

export interface MatchAttendanceRequest {
  teamId: string | null;
  spectators: number | null;
  tickets: TicketSaleInput[];
  notes: string | null;
}
