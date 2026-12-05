import { describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { ApiError } from '@/api/http';
import { useSquadDesks } from '@/components/trainings/squadDesks';
import type { ExerciseDto, SquadDetailDto, TrialPlayerDto } from '@/types/api';

const detail = (canManage: boolean) =>
  ({
    canManage,
    players: [{ id: 'p1', photoUrl: '/p1.png', position: 'Goalkeeper' }, { id: 'p2', photoUrl: null, position: null }],
    leftPlayers: [{ id: 'p3', photoUrl: null, position: 'Forward' }],
  }) as unknown as SquadDetailDto;
const library = [{ id: 'e1', name: 'Rondo 4x2' }] as unknown as ExerciseDto[];
const trials = [{ id: 't1', name: 'Jugador a prueba' }] as unknown as TrialPlayerDto[];

describe('la mesa de trabajo de una plantilla en la agenda', () => {
  it('la pide la primera vez y después usa la que ya tiene', async () => {
    const get = vi.spyOn(api.squads, 'get').mockResolvedValue(detail(true));
    vi.spyOn(api.trainings, 'exercises').mockResolvedValue(library);
    vi.spyOn(api.trainings, 'trialPlayers').mockResolvedValue(trials);
    const desks = useSquadDesks();

    const [first, second] = await Promise.all([desks.ensure('s1'), desks.ensure('s1')]);
    await desks.ensure('s1');

    expect(get).toHaveBeenCalledOnce();
    expect(first).toBe(second);
    expect(first.loaded).toBe(true);
    expect(first.library).toEqual(library);
    expect(first.trials).toEqual(trials);
    // Fotos solo de los de ahora; puestos también de los que causaron baja (salen en las listas pasadas).
    expect(first.photos).toEqual({ p1: '/p1.png', p2: null });
    expect(first.positions).toEqual({ p1: 'Goalkeeper', p2: null, p3: 'Forward' });
  });

  it('quien solo consulta no ve a los jugadores a prueba (ni los pide)', async () => {
    vi.spyOn(api.squads, 'get').mockResolvedValue(detail(false));
    vi.spyOn(api.trainings, 'exercises').mockResolvedValue(library);
    const trialPlayers = vi.spyOn(api.trainings, 'trialPlayers');

    const desk = await useSquadDesks().ensure('s1');

    expect(trialPlayers).not.toHaveBeenCalled();
    expect(desk.trials).toEqual([]);
    expect(desk.error).toBeNull();
  });

  it('si algo falla, avisa sin cerrar nada y lo vuelve a pedir la próxima vez', async () => {
    const get = vi.spyOn(api.squads, 'get').mockRejectedValueOnce(new ApiError(500, { detail: 'La API no responde.' })).mockResolvedValue(detail(true));
    vi.spyOn(api.trainings, 'exercises').mockResolvedValue(library);
    vi.spyOn(api.trainings, 'trialPlayers').mockResolvedValue(trials);
    const desks = useSquadDesks();

    const failed = await desks.ensure('s1');
    expect(failed.loaded).toBe(false);
    expect(failed.error).toBe('La API no responde.');
    expect(failed.library).toEqual(library);

    const retried = await desks.ensure('s1');
    expect(get).toHaveBeenCalledTimes(2);
    expect(retried.loaded).toBe(true);
    expect(retried.error).toBeNull();
  });

  it('sin poder leer los de prueba, lo dice', async () => {
    vi.spyOn(api.squads, 'get').mockResolvedValue(detail(true));
    vi.spyOn(api.trainings, 'exercises').mockResolvedValue(library);
    vi.spyOn(api.trainings, 'trialPlayers').mockRejectedValue(new ApiError(0, {}));

    const desk = await useSquadDesks().ensure('s1');

    expect(desk.error).toBe('No se han podido cargar los jugadores a prueba.');
  });

  it('cambiar la biblioteca o recargar la plantilla no toca lo demás', async () => {
    vi.spyOn(api.squads, 'get').mockResolvedValue(detail(true));
    vi.spyOn(api.trainings, 'exercises').mockResolvedValue(library);
    vi.spyOn(api.trainings, 'trialPlayers').mockResolvedValue(trials);
    const desks = useSquadDesks();
    await desks.ensure('s1');

    const other = [{ id: 'e2' }] as unknown as ExerciseDto[];
    desks.setLibrary('s1', other);
    await desks.reloadDetail('s1');

    expect(desks.deskOf('s1').library).toBe(other);
    expect(desks.deskOf('s1').trials).toEqual(trials);
    expect(desks.deskOf(null).loaded).toBe(false);
  });
});
