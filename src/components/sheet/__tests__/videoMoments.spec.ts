import { describe, expect, it } from 'vitest';
import { hasMoments, momentKindLabels, momentKindOrder, playerMoments, teamMoments } from '@/components/sheet/videoMoments';
import type { VideoAnalysisPartDto, VideoAnalysisPlayerDto, VideoAnalysisTeamDto, VideoPlayerMoments, VideoTeamMoments } from '@/types/api';

const noPlayerMoments: VideoPlayerMoments = {
  shots: [], shotsOnTarget: [], goals: [], saves: [], recoveries: [], ballLosses: [], passesCompleted: [], passesFailed: [], fouls: [], foulsReceived: [], offsides: [], distributions: [],
};
const noTeamMoments: VideoTeamMoments = { shots: [], shotsOnTarget: [], goals: [], corners: [], throwIns: [], goalKicks: [], fouls: [], offsides: [] };

const part = (overrides: Partial<VideoAnalysisPartDto> = {}) => ({ videoId: 'video-1', teams: [], players: [], ...overrides }) as unknown as VideoAnalysisPartDto;
const player = (moments: Partial<VideoPlayerMoments> | null) =>
  ({ tracklet: 1, team: 0, moments: moments && { ...noPlayerMoments, ...moments } }) as unknown as VideoAnalysisPlayerDto;
const team = (index: number, moments: Partial<VideoTeamMoments> | null, color = '#ffffff') =>
  ({ index, color, moments: moments && { ...noTeamMoments, ...moments } }) as unknown as VideoAnalysisTeamDto;

describe('momentos de un jugador en el vídeo', () => {
  it('una línea por acción, en orden, con lo que cuenta dos veces en una sola', () => {
    const moments = playerMoments(part(), player({
      goals: [100],
      shots: [100, 200, 300],
      shotsOnTarget: [100, 300],
      passesCompleted: [50],
      passesFailed: [60],
      ballLosses: [60, 400],
    }));

    expect(moments.map(({ t, label, kinds }) => ({ t, label, kinds }))).toEqual([
      { t: 50, label: 'Pase', kinds: ['passes'] },
      { t: 60, label: 'Pase fallado', kinds: ['passes', 'ballLosses'] },
      { t: 100, label: 'Gol · Tiro a puerta', kinds: ['goals', 'shots', 'shotsOnTarget'] },
      { t: 200, label: 'Tiro', kinds: ['shots'] },
      { t: 300, label: 'Tiro a puerta', kinds: ['shots', 'shotsOnTarget'] },
      { t: 400, label: 'Pérdida', kinds: ['ballLosses'] },
    ]);
    expect(moments.every((m) => m.videoId === 'video-1')).toBe(true);
  });

  it('dos acciones iguales en el mismo segundo son dos líneas', () => {
    const moments = playerMoments(part(), player({ passesCompleted: [30, 30] }));

    expect(moments.map((m) => m.label)).toEqual(['Pase', 'Pase']);
  });

  it('separa uno a uno: dos tiros en el mismo segundo y solo uno a puerta', () => {
    const moments = playerMoments(part(), player({ shots: [70, 70], shotsOnTarget: [70] }));

    expect(moments.map((m) => m.label)).toEqual(['Tiro a puerta', 'Tiro']);
  });

  it('sin momentos (análisis anteriores a Ojeador 2.1.2), nada', () => {
    expect(playerMoments(part(), player(null))).toEqual([]);
  });
});

describe('momentos de los equipos en el vídeo', () => {
  it('cada equipo con su lado, su nombre y su color', () => {
    const moments = teamMoments(
      part({ teams: [team(0, { corners: [10], shots: [20], shotsOnTarget: [20] }, '#ff0000'), team(1, { throwIns: [15] }, '#0000ff')] }),
      1,
      { ours: 'CD Vallobín', rival: 'Real Titánico' },
    );

    expect(moments).toEqual([
      { videoId: 'video-1', t: 10, label: 'Córner', kinds: ['corners'], side: 'rival', who: 'Real Titánico', color: '#ff0000' },
      { videoId: 'video-1', t: 20, label: 'Tiro a puerta', kinds: ['shots', 'shotsOnTarget'], side: 'rival', who: 'Real Titánico', color: '#ff0000' },
      { videoId: 'video-1', t: 15, label: 'Saque de banda', kinds: ['throwIns'], side: 'ours', who: 'CD Vallobín', color: '#0000ff' },
    ]);
  });

  it('hasMoments: la propuesta trae los momentos de algún equipo o jugador', () => {
    expect(hasMoments(part({ teams: [team(0, null)], players: [player(null)] }))).toBe(false);
    expect(hasMoments(part({ teams: [team(0, null)], players: [player({})] }))).toBe(true);
  });

  it('cada filtro tiene su nombre', () => {
    expect(momentKindOrder).toHaveLength(Object.keys(momentKindLabels).length);
    expect(momentKindOrder[0]).toBe('goals');
  });
});
