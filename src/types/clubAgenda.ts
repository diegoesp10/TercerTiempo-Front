import type { SquadAgendaItemDto } from './api';

/** Un equipo del club con su plantilla de la temporada que se está viendo (sin plantilla abierta no tiene agenda). */
export interface ClubAgendaTeamDto {
  teamId: string;
  teamName: string;
  teamShortName: string;
  crestUrl: string | null;
  squadId: string | null;
}

/** Un evento de la agenda de una plantilla del club, con el equipo y la plantilla de los que es. */
export interface ClubAgendaItemDto {
  teamId: string;
  squadId: string;
  event: SquadAgendaItemDto;
}

/** La agenda de todos los equipos del club entre dos fechas. Solo la cuenta de club, con su licencia vigente. */
export interface ClubAgendaDto {
  seasonLabel: string | null;
  teams: ClubAgendaTeamDto[];
  /** Por orden; un partido entre dos equipos del club sale una vez por equipo. */
  items: ClubAgendaItemDto[];
}

/** El equipo de un evento cuando el calendario junta varios (la agenda del club). */
export interface AgendaTeamRef {
  teamId: string;
  squadId: string;
  name: string;
  shortName: string;
  /** Su escudo o, si no tiene, el del club (el de su primer equipo). */
  crestUrl: string | null;
  /** Lo que lo distingue junto al escudo si comparte escudo con otro equipo del club («B» en el filial); sin nada, basta el escudo. */
  mark?: string | null;
}

/** Evento del calendario: el de la agenda de una plantilla y, si junta varios equipos, de cuál es. */
export type AgendaCalendarItem = SquadAgendaItemDto & { team?: AgendaTeamRef };
