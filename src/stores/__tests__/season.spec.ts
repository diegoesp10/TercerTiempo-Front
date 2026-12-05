import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { ApiError } from '@/api/http';
import * as http from '@/api/http';
import { useSeasonStore } from '@/stores/season';
import type { SeasonYearDto } from '@/types/api';

const seasons: SeasonYearDto[] = [
  { id: 's-2026', label: '2026-27', startsOn: '2026-07-01', endsOn: '2027-06-30', isCurrent: true },
  { id: 's-2025', label: '2025-26', startsOn: '2025-07-01', endsOn: '2026-06-30', isCurrent: false },
];

beforeEach(() => {
  setActivePinia(createPinia());
});

describe('temporada', () => {
  it('sin elegir ninguna, se ve la actual', async () => {
    vi.spyOn(api.seasons, 'list').mockResolvedValue(seasons);
    const season = useSeasonStore();

    await season.load();

    expect(season.loaded).toBe(true);
    expect(season.selectedId).toBeNull();
    expect(season.selected?.id).toBe('s-2026');
    expect(season.isCurrent).toBe(true);
  });

  it('elegir otra la guarda, la manda en cada petición y vacía la caché', () => {
    const clear = vi.spyOn(http, 'clearHttpCache');
    const season = useSeasonStore();
    season.seasons = seasons;

    season.select('s-2025');

    expect(season.selectedId).toBe('s-2025');
    expect(season.isCurrent).toBe(false);
    expect(localStorage.getItem('tt.season')).toBe('s-2025');
    expect(clear).toHaveBeenCalledOnce();
  });

  it('elegir la actual es volver a «sin elegir»; repetir la misma no hace nada', () => {
    const clear = vi.spyOn(http, 'clearHttpCache');
    const season = useSeasonStore();
    season.seasons = seasons;
    season.select('s-2025');

    season.select('s-2026');
    season.select('s-2026');

    expect(season.selectedId).toBeNull();
    expect(localStorage.getItem('tt.season')).toBeNull();
    expect(clear).toHaveBeenCalledTimes(2);
  });

  it('una temporada guardada que ya no existe se olvida al cargar', async () => {
    localStorage.setItem('tt.season', 's-1999');
    vi.spyOn(api.seasons, 'list').mockResolvedValue(seasons);
    const season = useSeasonStore();
    expect(season.selectedId).toBe('s-1999');

    await season.load();

    expect(season.selectedId).toBeNull();
    expect(localStorage.getItem('tt.season')).toBeNull();
  });

  it('sin respuesta de la API se sigue con la actual', async () => {
    vi.spyOn(api.seasons, 'list').mockRejectedValue(new ApiError(0, {}));
    const season = useSeasonStore();

    await season.load();

    expect(season.loaded).toBe(true);
    expect(season.selected).toBeNull();
    expect(season.isCurrent).toBe(true);
  });
});
