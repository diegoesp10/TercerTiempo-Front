import type { StaffRole } from '@/types/api';
import type { RescheduleEntryDto, RescheduleStatus } from '@/types/reschedules';
import { formatKickoff, staffRoleLabels, type Tone } from '@/utils/format';

export const rescheduleStatusLabels: Record<RescheduleStatus, string> = {
  Negotiating: 'En negociación',
  Agreed: 'Acordado',
  Applied: 'Aplicado',
  Declined: 'Rechazado',
  Withdrawn: 'Retirado',
  Cancelled: 'Anulado',
  Expired: 'Sin aplicar',
};

export const rescheduleStatusTone: Record<RescheduleStatus, Tone> = {
  Negotiating: 'blue',
  Agreed: 'green',
  Applied: 'green',
  Declined: 'red',
  Withdrawn: 'slate',
  Cancelled: 'slate',
  Expired: 'amber',
};

// Quien escribió, como se presenta en la conversación: el club con su nombre o el técnico con su función.
export const rescheduleAuthor = (entry: Pick<RescheduleEntryDto, 'authorName' | 'authorIsClub' | 'authorRole'>) =>
  entry.authorIsClub ? `${entry.authorName} (club)` : `${entry.authorName}, ${roleLabel(entry.authorRole)}`;

const roleLabel = (role: StaffRole | null) => (role ? staffRoleLabels[role] : 'Cuerpo técnico').toLowerCase();

// Lo que dice cada línea que no es un mensaje: la propuesta, la decisión o lo que pasa solo.
export function rescheduleEntryText(entry: RescheduleEntryDto, first: boolean): string {
  const when = entry.kickoffAt ? formatKickoff(entry.kickoffAt) : '';
  switch (entry.kind) {
    case 'Proposal':
      return first ? `Pide cambiar el horario y propone el ${when}` : `Propone el ${when}`;
    case 'Accepted':
      return `Acepta jugarlo el ${when}`;
    case 'Declined':
      return 'Rechaza el cambio de horario';
    case 'Withdrawn':
      return 'Retira la solicitud';
    case 'Cancelled':
      return 'Anula el acuerdo';
    case 'SentToFederation':
      return `Acuerdo enviado por correo a la federación${entry.text ? ` (${entry.text})` : ''}`;
    case 'MarkedSent':
      return 'Ha presentado el acuerdo en la federación';
    case 'Applied':
      return `La federación ha puesto el partido el ${when}`;
    case 'Expired':
      return 'Se cierra sin aplicarse: el partido empezó, se jugó o se canceló, o pasó la hora acordada';
    default:
      return '';
  }
}

export const rescheduleEntryIcon: Partial<Record<RescheduleEntryDto['kind'], string>> = {
  Proposal: 'clock-rotate-left',
  Accepted: 'handshake',
  Declined: 'circle-xmark',
  Withdrawn: 'arrow-rotate-left',
  Cancelled: 'ban',
  SentToFederation: 'envelope',
  MarkedSent: 'building-columns',
  Applied: 'calendar-check',
  Expired: 'hourglass-half',
};

// Lo que pasa solo (sin autor) o lo que hace la app: va centrado, como una nota, y no como un mensaje de un equipo.
export const isSystemEntry = (entry: RescheduleEntryDto) =>
  entry.teamId === null || entry.kind === 'SentToFederation';

// La fecha y la hora de un formulario (hora del navegador, como el resto de la app) como instante ISO.
export const toInstant = (date: string, time: string) => new Date(`${date}T${time}`).toISOString();
