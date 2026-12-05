import type { SquadTeamStatsDto, TeamMatchStatsInput, TeamRefDto, TeamStatsAveragesDto } from '@/types/api';
import { opponentOf } from '@/utils/crests';

export type TeamStatsRow = SquadTeamStatsDto['matches'][number];

type Counted = Exclude<keyof TeamMatchStatsInput, 'possessionPct' | 'notes'>;

const round = (value: number, digits: number) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

/**
 * Medias por partido como las calcula la API para la temporada: con dos decimales, la posesión solo sobre los partidos
 * en que se apuntó (con uno) y los penaltis y los goles a balón parado, en total. Sin partidos, null.
 */
export function averageTeamStats(stats: readonly TeamMatchStatsInput[]): TeamStatsAveragesDto | null {
  if (stats.length === 0) return null;
  const sum = (key: Counted) => stats.reduce((total, s) => total + s[key], 0);
  const avg = (key: Counted) => round(sum(key) / stats.length, 2);
  const possession = stats.map((s) => s.possessionPct).filter((p): p is number => p !== null);
  return {
    possessionPct: possession.length ? round(possession.reduce((a, b) => a + b, 0) / possession.length, 1) : null,
    cornersFor: avg('cornersFor'),
    cornersAgainst: avg('cornersAgainst'),
    shotsFor: avg('shotsFor'),
    shotsAgainst: avg('shotsAgainst'),
    shotsOnTargetFor: avg('shotsOnTargetFor'),
    shotsOnTargetAgainst: avg('shotsOnTargetAgainst'),
    offsidesFor: avg('offsidesFor'),
    offsidesAgainst: avg('offsidesAgainst'),
    foulsCommitted: avg('foulsCommitted'),
    foulsReceived: avg('foulsReceived'),
    setPieceGoalsFor: sum('setPieceGoalsFor'),
    setPieceGoalsAgainst: sum('setPieceGoalsAgainst'),
    penaltiesFor: sum('penaltiesFor'),
    penaltiesAgainst: sum('penaltiesAgainst'),
    penaltyGoalsFor: sum('penaltyGoalsFor'),
    penaltyGoalsAgainst: sum('penaltyGoalsAgainst'),
    throwInsFor: avg('throwInsFor'),
    throwInsAgainst: avg('throwInsAgainst'),
    goalKicksFor: avg('goalKicksFor'),
    goalKicksAgainst: avg('goalKicksAgainst'),
  };
}

/** Un rival contra el que hay datos apuntados: sus partidos por fecha y, si los hay, la ida y la vuelta. */
export interface RivalFaced {
  team: TeamRefDto;
  rows: TeamStatsRow[];
  first: TeamStatsRow | null;
  second: TeamStatsRow | null;
}

/** Los rivales con datos, por nombre. La ida y la vuelta las dice la API con el calendario entero, no con lo apuntado. */
export function rivalsFaced(rows: readonly TeamStatsRow[], teamId: string): RivalFaced[] {
  const byRival = new Map<string, RivalFaced>();
  for (const row of rows) {
    const team = opponentOf(row.match, teamId);
    const rival = byRival.get(team.id) ?? { team, rows: [], first: null, second: null };
    rival.rows.push(row);
    if (row.leg === 1) rival.first = row;
    if (row.leg === 2) rival.second = row;
    byRival.set(team.id, rival);
  }
  const rivals = [...byRival.values()];
  const kickoff = (row: TeamStatsRow) => new Date(row.match.kickoffAt).getTime();
  for (const rival of rivals) rival.rows.sort((a, b) => kickoff(a) - kickoff(b));
  return rivals.sort((a, b) => a.team.name.localeCompare(b.team.name, 'es'));
}
