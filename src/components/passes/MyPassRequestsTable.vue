<script setup lang="ts">
import { computed, ref } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import FitBox from '@/components/ui/FitBox.vue';
import type { SelectOption } from '@/components/ui/SearchSelect.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import SortPicker from '@/components/ui/SortPicker.vue';
import { confirmDialog } from '@/composables/useConfirm';
import { useSort } from '@/composables/useSort';
import type { MatchPassRequestStatus, MyPassRequestDto } from '@/types/api';
import { formatDate, passContents, passPrice, passRequestStatusLabels } from '@/utils/format';
import { fixture, passRequestTone, passTable as t, passTableSteps } from '@/components/passes/passes';

// Las solicitudes de acceso de la cuenta a lo interno de partidos de otros equipos: las pendientes se pueden retirar; de
// las aprobadas sale un pase que solo puede canjear ella (en «Por canjear»).
const props = defineProps<{ requests: MyPassRequestDto[] }>();
const emit = defineEmits<{ changed: [] }>();

type SortKey = 'created' | 'match' | 'state';
// Por estado: las pendientes, luego las aprobadas, las rechazadas y las retiradas.
const statusRank: Record<MatchPassRequestStatus, number> = { Pending: 3, Approved: 2, Rejected: 1, Cancelled: 0 };
const rows = computed(() => props.requests);
const { sorted, sortBy, state, sortKey, sortDesc } = useSort<MyPassRequestDto, SortKey>(
  rows,
  {
    created: (r) => Date.parse(r.createdAt),
    match: (r) => Date.parse(r.match.kickoffAt),
    state: (r) => statusRank[r.status] * 1e13 + Date.parse(r.decidedAt ?? r.createdAt),
  },
  'created',
);
const sortOptions: SelectOption[] = [
  { value: 'created', label: 'Fecha de la solicitud' },
  { value: 'match', label: 'Fecha del partido' },
  { value: 'state', label: 'Estado' },
];

function stateDetail(r: MyPassRequestDto) {
  if (r.status === 'Approved' && r.passPriceCents !== null) {
    const price = r.passPriceCents === 0 ? 'gratis' : `por ${passPrice(r.passPriceCents)}`;
    const what = `${passContents(r.passIncludesSheet, r.passIncludesVideo).toLowerCase()} ${price}`;
    return r.passRedeemed ? `Te dio ${what}: ya lo canjeaste` : r.passCode ? `Te da ${what}` : `Te dio ${what}, pero el pase ya no vale`;
  }
  if (r.status === 'Pending') return 'El club todavía no la ha decidido';
  if (r.status === 'Rejected') return r.decidedAt ? `El ${formatDate(r.decidedAt)}; puedes volver a pedirlo` : 'Puedes volver a pedirlo';
  return 'La retiraste';
}

const busy = ref<string | null>(null);
const error = ref<string | null>(null);

async function cancel(request: MyPassRequestDto) {
  if (!(await confirmDialog({ title: 'Retirar la solicitud', message: `El club de ${request.teamName} dejará de verla.`, confirmLabel: 'Retirar', danger: true }))) return;
  busy.value = request.id;
  error.value = null;
  try {
    await api.passes.cancelRequest(request.id);
    emit('changed');
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = null;
  }
}
</script>

<template>
  <div>
    <Alert v-if="error" kind="error" class="mb-3">{{ error }}</Alert>
    <FitBox :steps="passTableSteps" :class="t.box">
      <SortPicker
        :class="t.picker"
        :options="sortOptions"
        :sort-key="sortKey"
        :sort-desc="sortDesc"
        :kinds="{ created: 'date', match: 'date' }"
        label="Columna por la que se ordenan las solicitudes"
        @sort="sortBy"
      />
      <table :class="t.table">
        <thead :class="t.head">
          <tr>
            <SortHeader :class="t.th" label="Partido" title="Fecha del partido" v-bind="state('match')" @sort="sortBy('match')" />
            <SortHeader :class="t.th" label="Pides" title="Lo que pediste y cuándo" v-bind="state('created')" @sort="sortBy('created')" />
            <SortHeader :class="t.th" label="Estado" title="Pendientes, aprobadas, rechazadas y retiradas" v-bind="state('state')" @sort="sortBy('state')" />
            <th :class="t.th"><span class="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody :class="t.body">
          <tr v-for="request in sorted" :key="request.id" :class="t.row">
            <td :class="[t.td, t.match]">
              <p class="break-words font-medium text-slate-900">{{ fixture(request.match) }}</p>
              <p class="text-xs text-slate-500">J{{ request.match.matchday }} · {{ formatDate(request.match.kickoffAt) }} · a {{ request.teamName }}</p>
            </td>
            <td :class="t.td">
              <span :class="t.label">Pides: </span>{{ passContents(request.wantsSheet, request.wantsVideo) }}
              <p class="text-xs text-slate-500 group-data-[stacked]/passes:inline"><span class="hidden group-data-[stacked]/passes:inline"> · </span>el {{ formatDate(request.createdAt) }}</p>
              <p v-if="request.message" class="mt-1 break-words rounded bg-surface-2 px-2 py-1 text-xs text-slate-700">«{{ request.message }}»</p>
            </td>
            <td :class="t.td">
              <Badge :tone="passRequestTone[request.status]">{{ passRequestStatusLabels[request.status] }}</Badge>
              <p class="mt-0.5 text-xs text-slate-500 group-data-[stacked]/passes:ml-1.5 group-data-[stacked]/passes:inline">{{ stateDetail(request) }}</p>
            </td>
            <td :class="[t.td, t.actions]">
              <button
                v-if="request.status === 'Pending'"
                type="button"
                class="btn-ghost-danger btn-sm"
                v-busy="busy === request.id"
                :disabled="busy !== null"
                @click="cancel(request)"
              >
                Retirar
              </button>
              <RouterLink v-else-if="request.passCode && !request.passRedeemed" :to="{ name: 'pass', params: { code: request.passCode } }" class="btn-primary btn-sm">
                <Icon icon="ticket" class="mr-1.5 h-3 w-3" />Canjear
              </RouterLink>
              <RouterLink v-else-if="request.passRedeemed" :to="{ name: 'match', params: { matchId: request.match.id }, query: { vista: 'visitante' } }" class="btn-ghost btn-sm">Ver el partido</RouterLink>
            </td>
          </tr>
        </tbody>
      </table>
    </FitBox>
  </div>
</template>
