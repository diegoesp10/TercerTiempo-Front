import type { jsPDF as JsPdf } from 'jspdf';
import type { StaffRole } from '@/types/api';
import type { MatchRescheduleDto, MatchRescheduleViewDto, RescheduleEntryDto } from '@/types/reschedules';
import { staffRoleLabels } from '@/utils/format';

/**
 * El acuerdo de cambio de horario en papel (PDF A4), para presentarlo en la federación cuando la liga no tiene correo de la
 * federación en la app o el club prefiere llevarlo él: lo mismo que va por correo (el partido, la fecha que tenía, la
 * acordada y quién la propuso y la aceptó) y un hueco para la firma y el sello de cada club. Nunca los mensajes que se han
 * escrito los clubes.
 */
const PAGE = { width: 210, height: 297, margin: 18 };
const INK = [20, 20, 20] as const;
const MUTED = [110, 110, 110] as const;
const GRID = [190, 190, 190] as const;

// En hora de España, como el calendario de la liga, sea cual sea la zona del navegador.
const spainDate = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const spainTime = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' });
const spainDay = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'long', year: 'numeric' });

// «Sábado 12 de diciembre de 2026 a las 17:00».
export const agreementWhen = (iso: string) => {
  const at = new Date(iso);
  const day = spainDate.format(at).replace(/^(\p{L}+), /u, '$1 ');
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} a las ${spainTime.format(at)}`;
};

const roleLabel = (role: StaffRole | null) => (role ? staffRoleLabels[role] : 'Cuerpo técnico').toLowerCase();

function signer(entry: RescheduleEntryDto | undefined, teamName: (id: string | null) => string): string {
  if (!entry) return '—';
  const team = teamName(entry.teamId);
  // El club solo se nombra si no se llama como el equipo (un filial, por ejemplo): si no, se repetiría.
  const club = entry.authorName === team ? 'la cuenta del club' : `la cuenta del club (${entry.authorName})`;
  const who = entry.authorIsClub ? club : `${entry.authorName}, ${roleLabel(entry.authorRole)}`;
  return `${team}: ${who}, el ${spainDay.format(new Date(entry.createdAt))}`;
}

const last = (r: MatchRescheduleDto, kind: RescheduleEntryDto['kind']) =>
  [...r.entries].reverse().find((e) => e.kind === kind);

export async function downloadRescheduleAgreement(view: MatchRescheduleViewDto, reschedule: MatchRescheduleDto) {
  (await buildRescheduleAgreement(view, reschedule)).save(fileName(view));
}

export async function buildRescheduleAgreement(view: MatchRescheduleViewDto, reschedule: MatchRescheduleDto): Promise<JsPdf> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { match } = view;
  const teamName = (id: string | null) =>
    id === match.homeTeam.id ? match.homeTeam.name : id === match.awayTeam.id ? match.awayTeam.name : '';
  const width = PAGE.width - PAGE.margin * 2;
  let y = PAGE.margin;

  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text('TERCER TIEMPO · CAMBIO DE HORARIO', PAGE.margin, y);
  y += 10;

  doc.setTextColor(...INK);
  doc.setFontSize(17);
  doc.text('Solicitud de cambio de horario', PAGE.margin, y);
  y += 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  const addressee = view.federationName ? `A la atención de: ${view.federationName}` : 'A la atención de: la federación';
  doc.text(addressee, PAGE.margin, y);
  y += 8;

  const intro =
    'Los dos clubes del partido han acordado jugarlo en otra fecha y hora, y piden a la federación que lo cambie en el calendario de la competición.';
  const introLines = doc.splitTextToSize(intro, width) as string[];
  doc.text(introLines, PAGE.margin, y);
  y += introLines.length * 5 + 5;

  const rows: [string, string][] = [
    ['Competición', view.competitionName ?? '—'],
    ['Jornada', String(match.matchday)],
    ['Partido', `${match.homeTeam.name} - ${match.awayTeam.name}`],
    ['Campo', match.venue?.trim() || 'El del equipo local'],
    ['Fecha y hora actuales', match.status === 'Postponed' ? `Aplazado (estaba el ${agreementWhen(reschedule.originalKickoffAt).toLowerCase()})` : agreementWhen(reschedule.originalKickoffAt)],
    ['Fecha y hora acordadas', reschedule.agreedKickoffAt ? agreementWhen(reschedule.agreedKickoffAt) : '—'],
    ['Lo propuso', signer(last(reschedule, 'Proposal'), teamName)],
    ['Lo aceptó', signer(last(reschedule, 'Accepted'), teamName)],
  ];
  const labelWidth = 48;
  for (const [label, value] of rows) {
    const lines = doc.splitTextToSize(value, width - labelWidth) as string[];
    const height = Math.max(1, lines.length) * 5 + 4;
    doc.setDrawColor(...GRID);
    doc.line(PAGE.margin, y + height - 2, PAGE.margin + width, y + height - 2);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...MUTED);
    doc.text(label, PAGE.margin, y + 3);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...INK);
    doc.text(lines, PAGE.margin + labelWidth, y + 3);
    y += height;
  }

  y += 12;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Conformidad de los clubes', PAGE.margin, y);
  y += 6;
  const boxWidth = (width - 8) / 2;
  const boxHeight = 52;
  [match.homeTeam.name, match.awayTeam.name].forEach((team, index) => {
    const x = PAGE.margin + index * (boxWidth + 8);
    doc.setDrawColor(...GRID);
    doc.rect(x, y, boxWidth, boxHeight);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...INK);
    doc.text(doc.splitTextToSize(`Por ${team}`, boxWidth - 6) as string[], x + 3, y + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text('Nombre y cargo:', x + 3, y + 20);
    doc.line(x + 3, y + 28, x + boxWidth - 3, y + 28);
    doc.text('Firma y sello:', x + 3, y + 36);
  });
  y += boxHeight + 10;

  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  const footer = `Generado con Tercer Tiempo el ${spainDay.format(new Date())}. Acordado en la app el ${reschedule.agreedAt ? spainDay.format(new Date(reschedule.agreedAt)) : '—'}. Los mensajes que se han escrito los clubes no forman parte de esta solicitud.`;
  doc.text(doc.splitTextToSize(footer, width) as string[], PAGE.margin, Math.min(y, PAGE.height - PAGE.margin - 10));
  return doc;
}

function fileName(view: MatchRescheduleViewDto) {
  const clean = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `cambio-de-horario-${clean(view.match.homeTeam.name)}-${clean(view.match.awayTeam.name)}-J${view.match.matchday}.pdf`;
}
