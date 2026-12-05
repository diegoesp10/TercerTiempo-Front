<script setup lang="ts">
import { computed } from 'vue';
import Badge from '@/components/ui/Badge.vue';
import FitBox from '@/components/ui/FitBox.vue';
import type { SelectOption } from '@/components/ui/SearchSelect.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import SortPicker from '@/components/ui/SortPicker.vue';
import { useSort } from '@/composables/useSort';
import type { MyPendingPassDto } from '@/types/api';
import { formatDate, passContents, passPrice, passStatusLabels } from '@/utils/format';
import { fixture, pendingPassOrigin, passStatusTone, passTable as t, passTableSteps } from '@/components/passes/passes';

// Por canjear: los pases que solo puede canjear la cuenta, los de sus solicitudes aprobadas y los que le han mandado un
// club o un técnico. Los que aún valen, con su botón; los caducados y los revocados, para que se sepa qué pasó con cada uno.
const props = defineProps<{ passes: MyPendingPassDto[] }>();

// Uno con precio no se puede canjear mientras el club no tenga activa su cuenta de cobro.
const redeemable = (p: MyPendingPassDto) => p.status === 'Pending' && (p.priceCents === 0 || p.clubCanCharge);

function stateDetail(p: MyPendingPassDto) {
  if (p.status === 'Pending') return p.priceCents > 0 && !p.clubCanCharge ? 'El club aún no puede cobrarlo: inténtalo más adelante' : `Hasta el ${formatDate(p.expiresAt)}`;
  if (p.status === 'Expired') return p.fromRequest ? `Caducó el ${formatDate(p.expiresAt)}: vuelve a pedirlo desde el partido` : `Caducó el ${formatDate(p.expiresAt)} sin canjearse`;
  return p.fromRequest ? 'El club lo revocó antes de que lo canjearas' : 'Te lo retiraron antes de que lo canjearas';
}

// De partida, como llegan: primero los que aún valen (el que caduca antes, arriba).
type SortKey = 'order' | 'match' | 'price' | 'expires';
const rows = computed(() => props.passes);
const order = computed(() => new Map(props.passes.map((p, i) => [p.id, i])));
const { sorted, sortBy, state, sortKey, sortDesc } = useSort<MyPendingPassDto, SortKey>(
  rows,
  {
    order: (p) => -(order.value.get(p.id) ?? 0),
    match: (p) => Date.parse(p.match.kickoffAt),
    price: (p) => p.priceCents,
    expires: (p) => Date.parse(p.expiresAt),
  },
  'order',
  { ascendingFirst: ['expires'] },
);
const sortOptions: SelectOption[] = [
  { value: 'order', label: 'Los que aún valen, primero' },
  { value: 'expires', label: 'Fecha en que caduca' },
  { value: 'match', label: 'Fecha del partido' },
  { value: 'price', label: 'Precio' },
];
</script>

<template>
  <FitBox :steps="passTableSteps" :class="t.box">
    <SortPicker
      :class="t.picker"
      :options="sortOptions"
      :sort-key="sortKey"
      :sort-desc="sortDesc"
      :kinds="{ match: 'date', expires: 'date' }"
      label="Columna por la que se ordenan los pases por canjear"
      @sort="sortBy"
    />
    <table :class="t.table">
      <thead :class="t.head">
        <tr>
          <SortHeader :class="t.th" label="Partido" title="Fecha del partido" v-bind="state('match')" @sort="sortBy('match')" />
          <SortHeader :class="t.th" label="Incluye" title="Lo que abre y su precio (se paga al canjearlo)" v-bind="state('price')" @sort="sortBy('price')" />
          <SortHeader :class="t.th" label="Estado" title="Fecha hasta la que se puede canjear" v-bind="state('expires')" @sort="sortBy('expires')" />
          <th :class="t.th"><span class="sr-only">Acciones</span></th>
        </tr>
      </thead>
      <tbody :class="t.body">
        <tr v-for="pass in sorted" :key="pass.id" :class="t.row">
          <td :class="[t.td, t.match]">
            <p class="break-words font-medium text-slate-900">{{ fixture(pass.match) }}</p>
            <p class="text-xs text-slate-500">
              J{{ pass.match.matchday }} · {{ formatDate(pass.match.kickoffAt) }} · de {{ pass.teamName }}<template v-if="pass.clubName !== pass.teamName"> ({{ pass.clubName }})</template>
            </p>
            <p class="break-words text-xs text-slate-500">
              <Icon :icon="pass.fromRequest ? 'hand' : 'paper-plane'" class="mr-1 h-2.5 w-2.5 text-slate-400" />{{ pendingPassOrigin(pass) }}
            </p>
          </td>
          <td :class="t.td">
            <span :class="t.label">Incluye: </span>{{ passContents(pass.includesSheet, pass.includesVideo, pass.allowsDownload) }}
            <p class="text-xs text-slate-500 group-data-[stacked]/passes:inline"><span class="hidden group-data-[stacked]/passes:inline"> · </span>{{ passPrice(pass.priceCents, pass.currency) }}</p>
          </td>
          <td :class="t.td">
            <Badge :tone="passStatusTone[pass.status]">{{ passStatusLabels[pass.status] }}</Badge>
            <p class="mt-0.5 text-xs text-slate-500 group-data-[stacked]/passes:ml-1.5 group-data-[stacked]/passes:inline">{{ stateDetail(pass) }}</p>
          </td>
          <td :class="[t.td, t.actions]">
            <RouterLink v-if="redeemable(pass)" :to="{ name: 'pass', params: { code: pass.code } }" class="btn-primary btn-sm">
              <Icon icon="ticket" class="mr-1.5 h-3 w-3" />{{ pass.priceCents > 0 ? `Canjear (${passPrice(pass.priceCents, pass.currency)})` : 'Canjear' }}
            </RouterLink>
            <RouterLink v-else-if="pass.status !== 'Pending'" :to="{ name: 'match', params: { matchId: pass.match.id } }" class="btn-ghost btn-sm">Ir al partido</RouterLink>
          </td>
        </tr>
      </tbody>
    </table>
  </FitBox>
</template>
