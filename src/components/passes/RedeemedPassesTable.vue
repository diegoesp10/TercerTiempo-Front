<script setup lang="ts">
import { computed } from 'vue';
import FitBox from '@/components/ui/FitBox.vue';
import type { SelectOption } from '@/components/ui/SearchSelect.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import SortPicker from '@/components/ui/SortPicker.vue';
import { useSort } from '@/composables/useSort';
import type { MyPassDto } from '@/types/api';
import { formatDate, formatKickoff, passContents, passPrice } from '@/utils/format';
import { fixture, passTable as t, passTableSteps } from '@/components/passes/passes';

// Los pases que ha canjeado la cuenta: lo que le abren (acta interna, vídeo) de cada partido, para siempre.
const props = defineProps<{ passes: MyPassDto[] }>();

type SortKey = 'redeemed' | 'match' | 'price';
const rows = computed(() => props.passes);
const { sorted, sortBy, state, sortKey, sortDesc } = useSort<MyPassDto, SortKey>(
  rows,
  {
    redeemed: (p) => Date.parse(p.redeemedAt),
    match: (p) => Date.parse(p.match.kickoffAt),
    price: (p) => p.priceCents,
  },
  'redeemed',
);
const sortOptions: SelectOption[] = [
  { value: 'redeemed', label: 'Fecha en que lo canjeaste' },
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
      :kinds="{ redeemed: 'date', match: 'date' }"
      label="Columna por la que se ordenan los pases canjeados"
      @sort="sortBy"
    />
    <table :class="t.table">
      <thead :class="t.head">
        <tr>
          <SortHeader :class="t.th" label="Partido" title="Fecha del partido" v-bind="state('match')" @sort="sortBy('match')" />
          <SortHeader :class="t.th" label="Incluye" title="Lo que abre y lo que costó" v-bind="state('price')" @sort="sortBy('price')" />
          <SortHeader :class="t.th" label="Canjeado" title="Fecha en que lo canjeaste" v-bind="state('redeemed')" @sort="sortBy('redeemed')" />
          <th :class="t.th"><span class="sr-only">Acciones</span></th>
        </tr>
      </thead>
      <tbody :class="t.body">
        <tr v-for="pass in sorted" :key="pass.id" :class="t.row">
          <td :class="[t.td, t.match]">
            <p class="break-words font-medium text-slate-900">{{ fixture(pass.match) }}</p>
            <p class="text-xs text-slate-500">J{{ pass.match.matchday }} · {{ formatDate(pass.match.kickoffAt) }} · de {{ pass.teamName }}</p>
          </td>
          <td :class="t.td">
            <span :class="t.label">Incluye: </span>{{ passContents(pass.includesSheet, pass.includesVideo, pass.allowsDownload) }}
            <p class="text-xs text-slate-500 group-data-[stacked]/passes:inline"><span class="hidden group-data-[stacked]/passes:inline"> · </span>{{ passPrice(pass.priceCents, pass.currency) }}</p>
          </td>
          <td :class="t.td" class="whitespace-nowrap text-slate-600"><span :class="t.label">Canjeado el </span>{{ formatKickoff(pass.redeemedAt) }}</td>
          <td :class="[t.td, t.actions]">
            <RouterLink :to="{ name: 'match', params: { matchId: pass.match.id }, query: { vista: 'visitante' } }" class="btn-primary btn-sm">Ver el partido</RouterLink>
          </td>
        </tr>
      </tbody>
    </table>
  </FitBox>
</template>
