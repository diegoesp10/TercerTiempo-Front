import { inject, provide, type InjectionKey } from 'vue';
import { api } from '@/api';
import { useAsync } from '@/composables/useAsync';
import { useAuthStore } from '@/stores/auth';
import type { MyCallUpDto } from '@/types/api';

// Las convocatorias de partido del jugador. Las lee la agenda (para contar en su pestaña las que faltan por contestar)
// y la pestaña «Mis convocatorias» usa las mismas: al firmar una, el número de la pestaña cambia a la vez.
function load() {
  const auth = useAuthStore();
  return useAsync(() => (auth.playerSquad ? api.trainings.myCallUps() : Promise.resolve([] as MyCallUpDto[])), { redirectOnError: false });
}

type PlayerCallUps = ReturnType<typeof load>;
const KEY: InjectionKey<PlayerCallUps> = Symbol('player-callups');

export function providePlayerCallUps(): PlayerCallUps {
  const callUps = load();
  provide(KEY, callUps);
  return callUps;
}

export function usePlayerCallUps(): PlayerCallUps {
  return inject(KEY, null) ?? load();
}

/** Sin contestar: el convocado sin firmar y el no convocado sin darse por enterado, de partidos aún por empezar. */
export function pendingCallUps(list: readonly MyCallUpDto[] | null | undefined): MyCallUpDto[] {
  return (list ?? []).filter((c) => !c.closed && c.mine.response === 'Pending');
}
