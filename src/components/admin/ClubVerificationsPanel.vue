<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { adminApi } from '@/api/admin';
import { errorMessage } from '@/api/http';
import VerifiedBadge from '@/components/clubs/VerifiedBadge.vue';
import TeamName from '@/components/teams/TeamName.vue';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import InfoTip from '@/components/ui/InfoTip.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import { confirmDialog } from '@/composables/useConfirm';
import { useSort } from '@/composables/useSort';
import type { AdminClubDto } from '@/types/api';
import { formatDate } from '@/utils/format';

/**
 * Clubes con cuenta y su verificación: el administrador da o quita la insignia de verificado que sale junto al nombre del
 * club en el buscador, en Equipos y en la ficha de sus equipos. Un club que se da de alta con la invitación hecha para él
 * ya entra verificado.
 */
const props = defineProps<{ token: string }>();
const emit = defineEmits<{ unauthorized: [] }>();

const clubs = ref<AdminClubDto[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);
const saving = ref<string | null>(null);
const search = ref('');

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const filtered = computed(() => {
  const needle = normalize(search.value.trim());
  return needle ? clubs.value.filter((c) => [c.name, ...c.teamNames].some((name) => normalize(name).includes(needle))) : clubs.value;
});
const verifiedCount = computed(() => clubs.value.filter((c) => c.verifiedAt).length);

type SortKey = 'club' | 'registered' | 'verified';
const { sorted, sortBy, state } = useSort<AdminClubDto, SortKey>(
  filtered,
  {
    club: (c) => c.name,
    registered: (c) => Date.parse(c.registeredAt),
    // Sin verificar, los primeros al ordenar de menos a más.
    verified: (c) => (c.verifiedAt ? Date.parse(c.verifiedAt) : 0),
  },
  'club',
  { desc: false, ascendingFirst: ['club'] },
);

async function guard<T>(action: () => Promise<T>): Promise<T | undefined> {
  try {
    error.value = null;
    return await action();
  } catch (e) {
    if ((e as { status?: number }).status === 401) emit('unauthorized');
    else error.value = errorMessage(e);
    return undefined;
  }
}

async function load() {
  loading.value = true;
  const result = await guard(() => adminApi.clubs(props.token));
  if (result) clubs.value = result;
  loading.value = false;
}

async function setVerified(club: AdminClubDto, verified: boolean) {
  if (!verified) {
    const ok = await confirmDialog({
      title: `Quitar la verificación a ${club.name}`,
      message: 'Dejará de salir la insignia de verificado junto a su nombre. Si se vuelve a verificar, contará desde ese día.',
      confirmLabel: 'Quitar la verificación',
      danger: true,
    });
    if (!ok) return;
  }
  saving.value = club.id;
  const updated = await guard(() => adminApi.setClubVerification(props.token, club.id, verified));
  if (updated) clubs.value = clubs.value.map((c) => (c.id === updated.id ? updated : c));
  saving.value = null;
}

onMounted(load);
</script>

<template>
  <section class="card">
    <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-1">
        <h2 class="font-semibold text-slate-900">Clubes verificados</h2>
        <InfoTip label="Qué es la verificación">
          La insignia azul sale junto al nombre del club y de sus equipos en el buscador, en Equipos, en la ficha de cada
          equipo y en su panel, con la fecha desde la que está verificado. Un club que se da de alta con la invitación hecha
          para él entra verificado; aquí se verifica a mano o se le quita.
        </InfoTip>
      </div>
      <p v-if="clubs.length" class="text-xs text-slate-500">{{ verifiedCount }} de {{ clubs.length }} verificados</p>
    </div>

    <label class="mb-3 block max-w-sm">
      <span class="sr-only">Buscar un club</span>
      <input v-model="search" type="search" autocomplete="off" placeholder="Buscar por club o equipo" class="input" />
    </label>

    <Alert v-if="error" kind="error" class="mb-3">{{ error }}</Alert>
    <p v-if="!loading && clubs.length === 0" class="text-sm text-slate-500">Todavía no hay clubes con cuenta.</p>
    <p v-else-if="!loading && filtered.length === 0" class="text-sm text-slate-500">Ningún club coincide con la búsqueda.</p>

    <div v-else-if="filtered.length" class="overflow-x-auto rounded-lg border border-slate-200">
      <table class="min-w-full text-sm">
        <thead class="bg-slate-50 text-xs text-slate-500">
          <tr>
            <SortHeader class="px-3 py-2 text-left" label="Club" v-bind="state('club')" @sort="sortBy('club')" />
            <SortHeader class="col-md px-3 py-2 text-left" label="Alta" v-bind="state('registered')" @sort="sortBy('registered')" />
            <SortHeader class="px-3 py-2 text-left" label="Verificado" v-bind="state('verified')" @sort="sortBy('verified')" />
            <th class="px-3 py-2 text-right"><span class="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="club in sorted" :key="club.id">
            <td class="w-full max-w-0 px-3 py-2">
              <span class="flex min-w-0 items-center gap-1.5">
                <TeamName :name="club.name" :team-id="club.teamId" :crest-url="club.crestUrl" size="sm" class="font-medium text-slate-900" />
                <VerifiedBadge v-if="club.verifiedAt" :since="club.verifiedAt" :name="club.name" />
              </span>
              <span v-if="club.teamNames.length > 1" class="block break-words text-xs text-slate-500">{{ club.teamNames.join(' · ') }}</span>
            </td>
            <td class="col-md whitespace-nowrap px-3 py-2 text-xs text-slate-600">{{ formatDate(club.registeredAt) }}</td>
            <td class="whitespace-nowrap px-3 py-2 text-xs">
              <span v-if="club.verifiedAt" class="text-slate-700">Desde {{ formatDate(club.verifiedAt) }}</span>
              <Badge v-else tone="amber">Sin verificar</Badge>
            </td>
            <td class="whitespace-nowrap px-3 py-2 text-right">
              <button v-if="club.verifiedAt" type="button" class="btn-ghost-danger text-xs" v-busy="saving === club.id" :disabled="saving === club.id" @click="setVerified(club, false)">
                Quitar
              </button>
              <button v-else type="button" class="btn-secondary btn-sm" v-busy="saving === club.id" :disabled="saving === club.id" @click="setVerified(club, true)">
                Verificar
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
