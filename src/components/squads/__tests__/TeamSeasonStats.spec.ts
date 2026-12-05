import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TeamSeasonStats from '@/components/squads/TeamSeasonStats.vue';
import SearchSelect from '@/components/ui/SearchSelect.vue';
import { teamStatsApi } from '@/api/teamStats';
import type { MatchDto, SquadTeamStatsDto, TeamMatchStatsDto, TeamRefDto } from '@/types/api';

vi.mock('@/api/teamStats', () => ({ teamStatsApi: { season: vi.fn(), record: vi.fn() } }));

const team = (id: string, name: string): TeamRefDto => ({ id, name, shortName: name, crestUrl: null });
const own = team('own', 'CD Vallobín');
const lealtad = team('lea', 'CD Lealtad');
const avilés = team('avi', 'Real Avilés');

const stats = (cornersFor: number, cornersAgainst: number): TeamMatchStatsDto => ({
  possessionPct: null,
  cornersFor,
  cornersAgainst,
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
});

const match = (id: string, matchday: number, home: TeamRefDto, away: TeamRefDto, kickoffAt: string, homeGoals: number, awayGoals: number) =>
  ({ id, matchday, homeTeam: home, awayTeam: away, kickoffAt, homeGoals, awayGoals }) as MatchDto;

// Contra el Lealtad, ida (J2, fuera, 1-3) y vuelta (J17, en casa, 2-0); contra el Avilés, solo la ida con datos.
const season: SquadTeamStatsDto = {
  matchesRecorded: 3,
  averages: { ...stats(4, 3), possessionPct: null },
  matches: [
    { match: match('m1', 1, own, avilés, '2026-09-13T16:00:00Z', 1, 1), stats: stats(6, 1), leg: 1 },
    { match: match('m2', 2, lealtad, own, '2026-09-20T16:00:00Z', 3, 1), stats: stats(2, 5), leg: 1 },
    { match: match('m3', 17, own, lealtad, '2027-01-31T16:00:00Z', 2, 0), stats: stats(4, 3), leg: 2 },
  ],
};

async function open() {
  vi.mocked(teamStatsApi.season).mockResolvedValue(season);
  const wrapper = mount(TeamSeasonStats, { props: { squadId: 's', teamId: own.id } });
  await flushPromises();
  return wrapper;
}

const corners = (wrapper: Awaited<ReturnType<typeof open>>) => {
  const values = wrapper.get('[data-test="stat-cornersFor"]').findAll('span.tabular-nums');
  return [values[0].text(), values[1].text()];
};
const caption = (wrapper: Awaited<ReturnType<typeof open>>) => wrapper.get('[data-test="rival-caption"]').text();
const legButton = (wrapper: Awaited<ReturnType<typeof open>>, label: string) => wrapper.findAll('button').find((b) => b.text() === label)!;

describe('datos del equipo frente a un rival', () => {
  beforeEach(() => vi.clearAllMocks());

  it('empieza con la media de todos los rivales y ofrece cada rival con datos, de uno en uno', async () => {
    const wrapper = await open();

    expect(caption(wrapper)).toBe('Media en contra');
    expect(wrapper.text()).toContain('Sus rivales');
    expect(corners(wrapper)).toEqual(['4', '3']);
    const options = wrapper.getComponent(SearchSelect).props('options');
    expect(options.map((o) => o.label)).toEqual(['Media de sus rivales', 'CD Lealtad', 'Real Avilés']);
    expect(options.map((o) => o.hint)).toEqual(['3 partidos', '2 partidos', '1 partido']);
    expect(wrapper.text()).not.toContain('Vuelta');
  });

  it('con un rival enseña la media contra él y deja elegir la ida o la vuelta', async () => {
    const wrapper = await open();

    await wrapper.getComponent(SearchSelect).vm.$emit('update:modelValue', lealtad.id);
    expect(caption(wrapper)).toBe('Media · 2 partidos');
    expect(wrapper.text()).toContain('CD Lealtad');
    expect(corners(wrapper)).toEqual(['3', '4']);

    await legButton(wrapper, 'Ida').trigger('click');
    expect(caption(wrapper)).toBe('Ida · J2');
    expect(wrapper.text()).toContain('Fuera · 1-3');
    expect(corners(wrapper)).toEqual(['2', '5']);

    await legButton(wrapper, 'Vuelta').trigger('click');
    expect(caption(wrapper)).toBe('Vuelta · J17');
    expect(wrapper.text()).toContain('Casa · 2-0');
    expect(corners(wrapper)).toEqual(['4', '3']);
  });

  it('sin datos de la vuelta no deja elegirla, y al cambiar de rival vuelve a la media', async () => {
    const wrapper = await open();
    const select = wrapper.getComponent(SearchSelect);

    await select.vm.$emit('update:modelValue', lealtad.id);
    await legButton(wrapper, 'Vuelta').trigger('click');
    await select.vm.$emit('update:modelValue', avilés.id);

    expect(caption(wrapper)).toBe('Media · 1 partido');
    expect(legButton(wrapper, 'Vuelta').attributes('disabled')).toBeDefined();
    expect(legButton(wrapper, 'Vuelta').attributes('title')).toBe('La vuelta no tiene datos apuntados');

    await select.vm.$emit('update:modelValue', 'all');
    expect(caption(wrapper)).toBe('Media en contra');
    expect(corners(wrapper)).toEqual(['4', '3']);
  });
});
