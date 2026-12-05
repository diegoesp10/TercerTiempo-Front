import { describe, expect, it } from 'vitest';
import type { MatchDto, TeamMatchStatsDto, TeamRefDto } from '@/types/api';
import { averageTeamStats, rivalsFaced, type TeamStatsRow } from '@/utils/teamStats';

const team = (id: string, name: string): TeamRefDto => ({ id, name, shortName: name, crestUrl: null });
const own = team('own', 'CD Vallobín');
const lealtad = team('lea', 'CD Lealtad');
const avilés = team('avi', 'Real Avilés');

const stats = (over: Partial<TeamMatchStatsDto> = {}): TeamMatchStatsDto => ({
  possessionPct: null,
  cornersFor: 0,
  cornersAgainst: 0,
  shotsFor: 0,
  shotsAgainst: 0,
  shotsOnTargetFor: 0,
  shotsOnTargetAgainst: 0,
  offsidesFor: 0,
  offsidesAgainst: 0,
  foulsCommitted: 0,
  foulsReceived: 0,
  setPieceGoalsFor: 0,
  setPieceGoalsAgainst: 0,
  penaltiesFor: 0,
  penaltiesAgainst: 0,
  penaltyGoalsFor: 0,
  penaltyGoalsAgainst: 0,
  throwInsFor: 0,
  throwInsAgainst: 0,
  goalKicksFor: 0,
  goalKicksAgainst: 0,
  notes: null,
  updatedAt: '2026-10-01T10:00:00Z',
  videoAnalyzer: null,
  fromVideoAt: null,
  ...over,
});

const row = (id: string, home: TeamRefDto, away: TeamRefDto, kickoffAt: string, leg: 1 | 2 | null, over: Partial<TeamMatchStatsDto> = {}): TeamStatsRow => ({
  match: { id, matchday: 1, homeTeam: home, awayTeam: away, kickoffAt, homeGoals: 1, awayGoals: 0 } as MatchDto,
  stats: stats(over),
  leg,
});

describe('medias de los datos del equipo', () => {
  it('saca la media por partido, la posesión solo de los partidos en que se apuntó y los penaltis en total', () => {
    const averages = averageTeamStats([
      stats({ cornersFor: 5, cornersAgainst: 2, possessionPct: 60, penaltiesFor: 1, setPieceGoalsFor: 1 }),
      stats({ cornersFor: 2, cornersAgainst: 2, possessionPct: null, penaltiesFor: 1 }),
      stats({ cornersFor: 3, cornersAgainst: 1, possessionPct: 45 }),
    ]);

    expect(averages?.cornersFor).toBe(3.33);
    expect(averages?.cornersAgainst).toBe(1.67);
    expect(averages?.possessionPct).toBe(52.5);
    expect(averages?.penaltiesFor).toBe(2);
    expect(averages?.setPieceGoalsFor).toBe(1);
  });

  it('sin partidos no hay media', () => {
    expect(averageTeamStats([])).toBeNull();
  });
});

describe('rivales con datos', () => {
  it('junta los partidos de cada rival, con su ida y su vuelta, y los ordena por nombre', () => {
    const rivals = rivalsFaced(
      [
        row('m1', own, avilés, '2026-09-13T16:00:00Z', 1),
        row('m3', own, lealtad, '2027-02-07T16:00:00Z', 2),
        row('m2', lealtad, own, '2026-09-20T16:00:00Z', 1),
      ],
      own.id,
    );

    expect(rivals.map((r) => r.team.name)).toEqual(['CD Lealtad', 'Real Avilés']);
    expect(rivals[0].rows.map((r) => r.match.id)).toEqual(['m2', 'm3']);
    expect(rivals[0].first?.match.id).toBe('m2');
    expect(rivals[0].second?.match.id).toBe('m3');
    expect(rivals[1].first?.match.id).toBe('m1');
    expect(rivals[1].second).toBeNull();
  });
});
