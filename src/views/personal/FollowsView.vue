<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { api } from '@/api';
import FollowCard from '@/components/personal/FollowCard.vue';
import OwnToolsLocked from '@/components/personal/OwnToolsLocked.vue';
import Alert from '@/components/ui/Alert.vue';
import EmptyState from '@/components/ui/EmptyState.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import Spinner from '@/components/ui/Spinner.vue';
import { useAccountLicense } from '@/composables/useAccountLicense';
import { useAsync } from '@/composables/useAsync';
import type { FollowDto } from '@/types/api';

/**
 * «Seguimiento» de las cuentas de jugador y de entrenador, con club o sin él: los equipos y jugadores que siguen, con sus
 * próximos partidos y sus números oficiales, y una nota que solo ve quien sigue. Nunca nada interno de un club. El
 * jugador lo tiene como página propia; el técnico, como pestaña de su Agenda (`embedded`, sin cabecera).
 */
const props = withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false });
const license = useAccountLicense();
const { data, loading, error } = useAsync(() => api.personal.follows(), { redirectOnError: false });

const follows = shallowRef<FollowDto[]>([]);
watch(data, (value) => {
  follows.value = value ?? [];
});

const byName = (a: FollowDto, b: FollowDto) =>
  (a.player?.fullName ?? a.team.name).localeCompare(b.player?.fullName ?? b.team.name, 'es');
const teams = computed(() => follows.value.filter((f) => f.kind === 'Team').sort(byName));
const players = computed(() => follows.value.filter((f) => f.kind === 'Player').sort(byName));

function replace(updated: FollowDto) {
  follows.value = follows.value.map((f) => (f.id === updated.id ? updated : f));
}
function remove(id: string) {
  follows.value = follows.value.filter((f) => f.id !== id);
}
</script>

<template>
  <PageHeader v-if="!props.embedded" title="Seguimiento" subtitle="Equipos y jugadores que sigues: sus próximos partidos, sus números oficiales y tus notas, que solo ves tú." />
  <p v-else class="mb-4 max-w-2xl text-sm text-slate-500">Equipos y jugadores que sigues: sus próximos partidos, sus números oficiales y tus notas, que solo ves tú.</p>

  <OwnToolsLocked v-if="license.locked.value" :individual="license.individual.value" what="El seguimiento" />
  <Spinner v-else-if="loading && !data" />
  <Alert v-else-if="error" kind="error">{{ error }}</Alert>

  <template v-else-if="data">
    <EmptyState v-if="follows.length === 0" icon="star" title="Todavía no sigues a nadie" title-tag="h2">
      Pulsa «Seguir» en la ficha de un equipo o de un jugador: aquí verás sus próximos partidos y sus números, y podrás apuntar lo que quieras.
      <template #actions>
        <RouterLink :to="{ name: 'teams' }" class="btn-primary">Ver equipos</RouterLink>
        <RouterLink :to="{ name: 'league' }" class="btn-secondary">Ver la liga</RouterLink>
      </template>
    </EmptyState>

    <section v-if="teams.length" class="mb-8">
      <h2 class="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
        <Icon icon="shield-halved" class="h-4 w-4 text-brand-500" />Equipos <span class="text-sm font-normal text-slate-500">· {{ teams.length }}</span>
      </h2>
      <div class="grid gap-4 lg:grid-cols-2">
        <FollowCard v-for="follow in teams" :key="follow.id" :follow="follow" @changed="replace" @removed="remove" />
      </div>
    </section>

    <section v-if="players.length">
      <h2 class="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
        <Icon icon="user" class="h-4 w-4 text-brand-500" />Jugadores <span class="text-sm font-normal text-slate-500">· {{ players.length }}</span>
      </h2>
      <div class="grid gap-4 lg:grid-cols-2">
        <FollowCard v-for="follow in players" :key="follow.id" :follow="follow" @changed="replace" @removed="remove" />
      </div>
    </section>
  </template>
</template>
