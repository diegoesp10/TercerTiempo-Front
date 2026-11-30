/** Las columnas de números del acta interna, en el orden del editor del cuerpo técnico: las mismas al rellenarla y al leerla. */
export type SheetStatKey =
  | 'goals'
  | 'assists'
  | 'shots'
  | 'shotsOnTarget'
  | 'passesCompleted'
  | 'passesAttempted'
  | 'ballLosses'
  | 'recoveries'
  | 'clearances'
  | 'tackles'
  | 'interceptions'
  | 'saves'
  | 'fouls';

export const sheetStatColumns: { key: SheetStatKey; label: string; title: string }[] = [
  { key: 'goals', label: 'G', title: 'Goles' },
  { key: 'assists', label: 'A', title: 'Asistencias de gol' },
  { key: 'shots', label: 'T', title: 'Tiros' },
  { key: 'shotsOnTarget', label: 'TP', title: 'Tiros a puerta' },
  { key: 'passesCompleted', label: 'PasC', title: 'Pases completados' },
  { key: 'passesAttempted', label: 'PasI', title: 'Pases intentados' },
  { key: 'ballLosses', label: 'Pér', title: 'Pérdidas de balón' },
  { key: 'recoveries', label: 'Rec', title: 'Recuperaciones de balón' },
  { key: 'clearances', label: 'Desp', title: 'Despejes' },
  { key: 'tackles', label: 'Ent', title: 'Entradas' },
  { key: 'interceptions', label: 'Int', title: 'Intercepciones' },
  { key: 'saves', label: 'Par', title: 'Paradas' },
  { key: 'fouls', label: 'F', title: 'Faltas cometidas' },
];

/** Orden de las líneas del acta en solo lectura; `lineup` es el del acta (titulares, minutos y dorsal) y no tiene columna. */
export type SheetLineSortKey = 'lineup' | 'dorsal' | 'player' | 'started' | 'minutes' | SheetStatKey | 'yellowCards' | 'redCard' | 'rating';

export const videoActionsTitle =
  'La nota aún no cuenta sus tiros, pases, paradas, recuperaciones ni pérdidas: los puso el vídeo, que solo los ve mientras lo identifica. Cuentan cuando el cuerpo técnico guarda el acta.';
