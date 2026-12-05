import { shallowRef } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import type { ExerciseDto, Position, SquadDetailDto, TrialPlayerDto } from '@/types/api';

/**
 * Lo que una agenda (la del técnico o la del club) necesita de una plantilla para trabajar en ella (lo que antes tenía su
 * pestaña «Agenda»): la plantilla (fotos y puestos para pasar lista, y si quien mira puede cambiar algo), su biblioteca de
 * ejercicios y los jugadores a prueba. Se pide la primera vez que hace falta (al abrir uno de sus entrenamientos, al
 * prepararle uno o al elegirla) y se guarda mientras la agenda está abierta.
 */
export interface SquadDesk {
  detail: SquadDetailDto | null;
  library: ExerciseDto[];
  trials: TrialPlayerDto[];
  /** Foto y puesto de cada ficha (también de las que causaron baja: salen en las listas ya pasadas). */
  photos: Record<string, string | null>;
  positions: Record<string, Position | null>;
  /** Lo que no se ha podido cargar, para avisar sin cerrar nada. */
  error: string | null;
  loaded: boolean;
}

const EMPTY: SquadDesk = { detail: null, library: [], trials: [], photos: {}, positions: {}, error: null, loaded: false };

function withDetail(desk: SquadDesk, detail: SquadDetailDto): SquadDesk {
  const everyone = [...detail.players, ...(detail.leftPlayers ?? [])];
  return {
    ...desk,
    detail,
    photos: Object.fromEntries(detail.players.map((p) => [p.id, p.photoUrl])),
    positions: Object.fromEntries(everyone.map((p) => [p.id, p.position ?? null])),
  };
}

export function useSquadDesks() {
  const desks = shallowRef<Record<string, SquadDesk>>({});
  const loading = new Map<string, Promise<SquadDesk>>();

  const deskOf = (squadId: string | null | undefined): SquadDesk => (squadId ? desks.value[squadId] ?? EMPTY : EMPTY);
  function patch(squadId: string, change: (desk: SquadDesk) => SquadDesk) {
    desks.value = { ...desks.value, [squadId]: change(deskOf(squadId)) };
  }

  async function load(squadId: string): Promise<SquadDesk> {
    const [detail, library] = await Promise.allSettled([api.squads.get(squadId), api.trainings.exercises(squadId)]);
    // Los de prueba los ve y los apunta quien lleva la plantilla; a quien solo consulta, la API se los niega.
    const trials = detail.status === 'fulfilled' && detail.value.canManage ? await api.trainings.trialPlayers(squadId).catch(() => null) : [];
    const failed = [detail, library].find((r): r is PromiseRejectedResult => r.status === 'rejected');
    patch(squadId, (desk) => {
      const next: SquadDesk = {
        ...desk,
        library: library.status === 'fulfilled' ? library.value : desk.library,
        trials: trials ?? desk.trials,
        error: failed ? errorMessage(failed.reason) : trials === null ? 'No se han podido cargar los jugadores a prueba.' : null,
        // Si algo falla, la próxima vez que haga falta se vuelve a pedir.
        loaded: !failed,
      };
      return detail.status === 'fulfilled' ? withDetail(next, detail.value) : next;
    });
    return deskOf(squadId);
  }

  /** La primera vez la pide; las demás, la que ya hay (o la que está llegando). */
  function ensure(squadId: string): Promise<SquadDesk> {
    if (deskOf(squadId).loaded) return Promise.resolve(deskOf(squadId));
    let pending = loading.get(squadId);
    if (!pending) {
      pending = load(squadId).finally(() => loading.delete(squadId));
      loading.set(squadId, pending);
    }
    return pending;
  }

  // Tras hacer ficha a uno de prueba: la plantilla tiene un jugador más y la lista de prueba cambia.
  async function reloadDetail(squadId: string) {
    try {
      const detail = await api.squads.get(squadId);
      patch(squadId, (desk) => withDetail(desk, detail));
    } catch (e) {
      patch(squadId, (desk) => ({ ...desk, error: errorMessage(e) }));
    }
  }
  async function reloadTrials(squadId: string) {
    if (!deskOf(squadId).detail?.canManage) return;
    try {
      const trials = await api.trainings.trialPlayers(squadId);
      patch(squadId, (desk) => ({ ...desk, trials }));
    } catch (e) {
      patch(squadId, (desk) => ({ ...desk, error: errorMessage(e) }));
    }
  }
  function setLibrary(squadId: string, library: ExerciseDto[]) {
    patch(squadId, (desk) => ({ ...desk, library }));
  }

  return { deskOf, ensure, reloadDetail, reloadTrials, setLibrary };
}
