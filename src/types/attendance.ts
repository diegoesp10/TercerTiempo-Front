import type { MatchDto } from './api';

/** Un tipo de entrada de la taquilla: general, socios, niños... con su precio en céntimos, las vendidas (a mano y en la puerta) y lo que suman. */
export interface TicketSaleDto {
  id: string;
  name: string;
  priceCents: number;
  sold: number;
  amountCents: number;
}

/** Un tipo de entrada y su precio, para proponerlo en la siguiente taquilla. */
export interface TicketTypeDto {
  name: string;
  priceCents: number;
}

/** Partido propio del club: los que no trae la liga (amistoso, copa, torneo u otro), creados desde la taquilla. */
export type OwnMatchKind = 'Friendly' | 'Cup' | 'Tournament' | 'Other';

export interface OwnMatchDto {
  id: string;
  teamId: string;
  kind: OwnMatchKind;
  /** Contra quién se juega, escrito a mano; puede faltar si hay título. */
  opponent: string | null;
  /** Cómo se llama: la competición y la ronda, el torneo, la fiesta...; puede faltar si hay rival. */
  title: string | null;
  kickoffAt: string;
  /** El campo, si no es el de siempre. */
  venue: string | null;
}

export interface OwnMatchRequest {
  teamId: string;
  kind: OwnMatchKind;
  opponent: string | null;
  title: string | null;
  kickoffAt: string;
  venue: string | null;
}

/** La taquilla de un partido en casa de uno de los equipos del club (apuntada o todavía no). */
export interface MatchAttendanceDto {
  matchId: string;
  teamId: string;
  teamName: string;
  match: MatchDto;
  /** El partido ya ha empezado. */
  started: boolean;
  /** Hoy es el día del partido (hora de España). */
  isToday: boolean;
  /** Ahora se puede abrir (o volver a abrir) la taquilla en directo: el día del partido, sin estar ya abierta. */
  canOpen: boolean;
  /** Ahora se puede apuntar o corregir a mano: desde el día del partido y con la taquilla cerrada. */
  canRecord: boolean;
  /** Ya tiene taquilla: se abrió en directo o se apuntó a mano. */
  recorded: boolean;
  /** Preparada (tipos, precios o el enlace de la puerta) pero todavía sin abrir ni apuntar. */
  prepared: boolean;
  isOpen: boolean;
  openedAt: string | null;
  closedAt: string | null;
  /** Personas que entraron (con entrada y sin ella); null si no se ha apuntado. */
  spectators: number | null;
  /** Personas sin entrada (socios, invitados...). */
  freeEntries: number;
  ticketsSold: number;
  revenueCents: number;
  tickets: TicketSaleDto[];
  notes: string | null;
  updatedAt: string | null;
  /** Tiene un enlace para la puerta. */
  hasDoorLink: boolean;
  /** Huella de lo apuntado: se manda al corregir para no pisar lo que haya entrado entretanto. */
  stamp: string;
  /** Si es un partido propio del club (no de la liga), sus datos para editarlo. */
  own: OwnMatchDto | null;
}

export interface ClubAttendanceTeamDto {
  teamId: string;
  teamName: string;
  crestUrl: string | null;
}

/** La taquilla de los partidos en casa de los equipos del club en la temporada que se está viendo. Solo la ve la cuenta de club. */
export interface ClubAttendanceDto {
  seasonLabel: string | null;
  currency: string;
  teams: ClubAttendanceTeamDto[];
  /** Del más reciente al más antiguo, sin los cancelados (salvo que tengan taquilla). */
  matches: MatchAttendanceDto[];
  /** Tipos de entrada y precios de la última taquilla, para proponerlos en la siguiente. */
  lastTickets: TicketTypeDto[];
}

/** Una línea al apuntar a mano: con el id de una que ya estaba se conserva (y lo contado en la puerta); sin él, es nueva. */
export interface TicketSaleInput {
  id: string | null;
  name: string;
  priceCents: number;
  sold: number;
}

export interface MatchAttendanceRequest {
  freeEntries: number;
  tickets: TicketSaleInput[];
  notes: string | null;
  /** La huella de lo que se estaba corrigiendo: si ha cambiado entretanto, la API lo rechaza. */
  stamp: string | null;
}

/** Quién lleva la taquilla en directo: la cuenta del club (por el partido) o quien tiene el enlace de la puerta (por su código). */
export type BoxOfficeTarget = { kind: 'club'; matchId: string } | { kind: 'door'; token: string };

export type BoxOfficeStatus = 'NotOpened' | 'Open' | 'Closed';

/** Un tipo de entrada en la taquilla en directo: cuántas lleva, lo que suman y cuántas ha apuntado este móvil. */
export interface BoxOfficeTicketDto {
  id: string;
  name: string;
  priceCents: number;
  count: number;
  amountCents: number;
  mine: number;
}

/** La taquilla en directo de un partido, para la cuenta del club o para quien tiene el enlace de la puerta. */
export interface BoxOfficeDto {
  matchId: string;
  teamName: string;
  match: MatchDto;
  currency: string;
  status: BoxOfficeStatus;
  /** Ahora se puede abrir: el día del partido (con el enlace de la puerta, solo la primera vez). */
  canOpen: boolean;
  /** La mira quien tiene el enlace de la puerta. */
  byDoor: boolean;
  openedAt: string | null;
  closedAt: string | null;
  tickets: BoxOfficeTicketDto[];
  freeEntries: number;
  freeEntriesMine: number;
  people: number;
  revenueCents: number;
  peopleMine: number;
  revenueMineCents: number;
  /** Otros móviles que han apuntado entradas en el último cuarto de hora. */
  otherDevices: number;
  stamp: string;
  /** Código del enlace de la puerta; solo para la cuenta del club. */
  doorToken: string | null;
  /** Último día en que vale el enlace de la puerta (aaaa-mm-dd). */
  doorLinkLastDay: string | null;
  /** Si es un partido propio del club (no de la liga). */
  own: OwnMatchDto | null;
}

export interface BoxOfficeStampDto {
  stamp: string;
}

export interface TicketTypeInput {
  id: string | null;
  name: string;
  priceCents: number;
}

export type BoxOfficeOperationKind = 'Enter' | 'Undo';

/** Un toque en la puerta (una persona, con su tipo de entrada o sin entrada) o un «Deshacer» del toque con ese id. */
export interface BoxOfficeOperationInput {
  id: string;
  kind: BoxOfficeOperationKind;
  ticketId: string | null;
  /** La hora del móvil al tocar (ISO). */
  at: string;
}

export interface RejectedOperationDto {
  id: string;
  code: string;
}

export interface BoxOfficeEntriesResultDto {
  boxOffice: BoxOfficeDto;
  rejected: RejectedOperationDto[];
}
