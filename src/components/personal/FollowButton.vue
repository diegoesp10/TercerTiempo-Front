<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import { confirmDialog } from '@/composables/useConfirm';
import { useAuthStore } from '@/stores/auth';
import type { FollowKind, FollowTargetsDto } from '@/types/api';

/**
 * «Seguir» en la ficha de un equipo o de un jugador: solo para las cuentas de jugador y de entrenador con licencia (la
 * de su club o la individual). A quien no puede seguir no se le enseña nada. Lo seguido sale en «Seguimiento».
 */
const props = defineProps<{ kind: FollowKind; teamId: string; rosterEntryId?: string | null; name: string; small?: boolean }>();

const auth = useAuthStore();
const targets = shallowRef<FollowTargetsDto | null>(null);
const busy = ref(false);
const error = ref<string | null>(null);

async function load() {
  targets.value = null;
  if (!auth.isAuthenticated || auth.isClub) return;
  try {
    targets.value = await api.personal.followTargets();
  } catch {
    // Sin respuesta no se enseña el botón.
  }
}
watch(() => [auth.isAuthenticated, auth.account?.type, props.teamId, props.rosterEntryId], () => void load(), { immediate: true });

const current = computed(() =>
  targets.value?.follows.find((f) =>
    props.kind === 'Team' ? f.kind === 'Team' && f.teamId === props.teamId : f.kind === 'Player' && f.rosterEntryId === props.rosterEntryId,
  ) ?? null,
);
const full = computed(() => !!targets.value && !current.value && targets.value.follows.length >= targets.value.max);
const title = computed(() => {
  if (current.value) return `Dejar de seguir a ${props.name}`;
  if (full.value) return `Ya sigues a ${targets.value!.max}, lo máximo: deja de seguir a alguien en «Seguimiento»`;
  return `Seguir a ${props.name}: sale en «Seguimiento», con sus próximos partidos${props.kind === 'Player' ? ' y sus números' : ''}`;
});

async function toggle() {
  if (busy.value || !targets.value) return;
  // Aquí no se sabe si le puso nota: se pregunta siempre, que con el seguimiento se va también la nota.
  if (current.value) {
    const ok = await confirmDialog({
      title: `Dejar de seguir a ${props.name}`,
      message: 'Deja de salir en «Seguimiento» y, si le habías puesto una nota, se borra con él.',
      confirmLabel: 'Dejar de seguir',
      danger: true,
    });
    if (!ok || !current.value) return;
  }
  busy.value = true;
  error.value = null;
  try {
    if (current.value) {
      await api.personal.unfollow(current.value.id);
    } else {
      await api.personal.follow({ kind: props.kind, teamId: props.kind === 'Team' ? props.teamId : null, rosterEntryId: props.rosterEntryId ?? null, note: null });
    }
    targets.value = await api.personal.followTargets();
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <span v-if="targets?.canFollow" class="inline-flex flex-col items-end gap-1">
    <button
      type="button"
      class="shrink-0 whitespace-nowrap"
      :class="[current ? 'btn-secondary' : 'btn-primary', small ? 'btn-sm py-1.5' : '']"
      v-busy="busy"
      :disabled="busy || full"
      :title="title"
      :aria-pressed="!!current"
      @click="toggle"
    >
      <Icon icon="star" class="mr-1.5 h-3.5 w-3.5" :class="current ? 'text-gold' : ''" />{{ current ? 'Siguiendo' : 'Seguir' }}
    </button>
    <span v-if="error" class="text-xs text-danger">{{ error }}</span>
  </span>
</template>
