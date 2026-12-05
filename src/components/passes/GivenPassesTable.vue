<script setup lang="ts">
import { computed, ref } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import type { ChoiceOption } from '@/components/ui/choice';
import FitBox from '@/components/ui/FitBox.vue';
import type { SelectOption } from '@/components/ui/SearchSelect.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import SortPicker from '@/components/ui/SortPicker.vue';
import { useSort } from '@/composables/useSort';
import type { GivenPassDto, MatchPassStatus } from '@/types/api';
import { formatDate, formatKickoff, passContents, passPrice, passStatusLabels } from '@/utils/format';
import { confirmRevoke, fixture, passLink, passStatusTone, passTable as t, passTableSteps, revocable, useCopy } from '@/components/passes/passes';

// Los pases que ha dado una cuenta, con si los han canjeado, quién y cuándo. El técnico ve los suyos; el club, los de
// todos sus equipos con quién dio cada uno. Revocar, como en el acta interna: solo quien sigue llevando la plantilla y
// solo los que siguen sin canjear (uno canjeado, aunque fuera gratis, ya es de quien lo canjeó).
const props = defineProps<{
  passes: GivenPassDto[];
  /** Los del club: columna «Dado por» y el texto en plural. */
  club?: boolean;
}>();
const emit = defineEmits<{ changed: [] }>();

type Filter = 'all' | 'pending' | 'redeemed' | 'closed';
const filter = ref<Filter>('all');
const matches = (status: MatchPassStatus, f: Filter) =>
  f === 'all' || (f === 'pending' ? status === 'Pending' : f === 'redeemed' ? status === 'Redeemed' : status === 'Expired' || status === 'Revoked');
const filterOptions = computed<ChoiceOption<Filter>[]>(() =>
  (
    [
      ['all', 'Todos'],
      ['pending', 'Sin canjear'],
      ['redeemed', 'Canjeados'],
      ['closed', 'Caducados o revocados'],
    ] as const
  ).map(([value, label]) => ({ value, label, count: props.passes.filter((p) => matches(p.pass.status, value)).length })),
);
const rows = computed(() => props.passes.filter((p) => matches(p.pass.status, filter.value)));

type SortKey = 'created' | 'match' | 'price' | 'state' | 'givenBy';
// Por estado: los canjeados, luego los que aún valen, los caducados y los revocados; dentro de cada uno, por su fecha.
const statusRank: Record<MatchPassStatus, number> = { Redeemed: 3, Pending: 2, Expired: 1, Revoked: 0 };
const { sorted, sortBy, state, sortKey, sortDesc } = useSort<GivenPassDto, SortKey>(
  rows,
  {
    created: (r) => Date.parse(r.pass.createdAt),
    match: (r) => Date.parse(r.match.kickoffAt),
    price: (r) => r.pass.priceCents,
    state: (r) => statusRank[r.pass.status] * 1e13 + Date.parse(r.pass.redeemedAt ?? r.pass.expiresAt),
    givenBy: (r) => r.givenByCoach ?? 'El club',
  },
  'created',
  { ascendingFirst: ['givenBy'] },
);
const sortOptions = computed<SelectOption[]>(() => [
  { value: 'created', label: 'Fecha del pase' },
  { value: 'match', label: 'Fecha del partido' },
  { value: 'state', label: 'Estado' },
  { value: 'price', label: 'Precio' },
  ...(props.club ? [{ value: 'givenBy', label: 'Dado por' }] : []),
]);

// Qué ha pasado con él: quién lo canjeó y cuándo, hasta cuándo vale o cuándo caducó.
function stateDetail(pass: GivenPassDto['pass']) {
  if (pass.status === 'Redeemed') return `${pass.redeemedBy ?? 'Una cuenta'} · ${pass.redeemedAt ? formatKickoff(pass.redeemedAt) : ''}`;
  if (pass.status === 'Pending') return `Canjeable hasta el ${formatDate(pass.expiresAt)}`;
  if (pass.status === 'Expired') return `Caducó el ${formatDate(pass.expiresAt)} sin canjearse`;
  return pass.redeemedBy ? `Lo había canjeado ${pass.redeemedBy}: ya no lo ve` : 'El código ya no vale';
}

const { copied, copy } = useCopy();
const busy = ref<string | null>(null);
const error = ref<string | null>(null);

async function revoke(row: GivenPassDto) {
  if (!(await confirmRevoke(row.pass))) return;
  busy.value = row.pass.id;
  error.value = null;
  try {
    await api.passes.revoke(row.squadId, row.match.id, row.pass.id);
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
    <ChoiceToggle v-model="filter" :options="filterOptions" label="Qué pases enseñar" size="xs" min-item="8rem" />

    <p v-if="passes.length === 0" class="mt-4 text-sm text-slate-500">
      {{ club ? 'Todavía no habéis dado ningún pase.' : 'Todavía no has dado ningún pase.' }}
    </p>
    <p v-else-if="rows.length === 0" class="mt-4 text-sm text-slate-500">Ninguno con este filtro.</p>

    <FitBox v-else :steps="passTableSteps" :class="t.box" class="mt-3">
      <SortPicker
        :class="t.picker"
        :options="sortOptions"
        :sort-key="sortKey"
        :sort-desc="sortDesc"
        :kinds="{ created: 'date', match: 'date', givenBy: 'text' }"
        label="Columna por la que se ordenan los pases"
        @sort="sortBy"
      />
      <table :class="t.table">
        <thead :class="t.head">
          <tr>
            <SortHeader :class="t.th" label="Pase" title="Fecha en que se generó" v-bind="state('created')" @sort="sortBy('created')" />
            <SortHeader :class="t.th" label="Partido" title="Fecha del partido" v-bind="state('match')" @sort="sortBy('match')" />
            <SortHeader :class="t.th" label="Incluye" title="Lo que abre y su precio" v-bind="state('price')" @sort="sortBy('price')" />
            <SortHeader :class="t.th" label="Estado" title="Canjeado (por quién y cuándo), sin canjear, caducado o revocado" v-bind="state('state')" @sort="sortBy('state')" />
            <SortHeader v-if="club" :class="t.th" label="Dado por" v-bind="state('givenBy')" @sort="sortBy('givenBy')" />
            <th :class="t.th"><span class="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody :class="t.body">
          <tr v-for="r in sorted" :key="r.pass.id" :class="t.row">
            <td :class="t.td">
              <p class="whitespace-nowrap">
                <code class="font-figures tracking-widest text-slate-900">{{ r.pass.code }}</code>
                <Badge v-if="r.pass.fromRequest" tone="slate" class="ml-1.5">Solicitud</Badge>
                <Badge v-else-if="r.pass.forAccount" tone="blue" class="ml-1.5">Mandado</Badge>
              </p>
              <p class="text-xs text-slate-500">
                Generado el {{ formatDate(r.pass.createdAt) }}<template v-if="r.pass.forAccount && !r.pass.fromRequest"> · mandado a {{ r.pass.forAccount }}</template><template v-if="r.pass.recipient"> · para {{ r.pass.recipient }}</template>
              </p>
            </td>
            <td :class="[t.td, t.match]">
              <p class="break-words text-slate-900">{{ fixture(r.match) }}</p>
              <p class="text-xs text-slate-500">J{{ r.match.matchday }} · {{ formatDate(r.match.kickoffAt) }} · {{ r.teamName }}</p>
            </td>
            <td :class="t.td">
              <span :class="t.label">Incluye: </span>{{ passContents(r.pass.includesSheet, r.pass.includesVideo, r.pass.allowsDownload) }}
              <p class="text-xs text-slate-500 group-data-[stacked]/passes:inline"><span class="hidden group-data-[stacked]/passes:inline"> · </span>{{ passPrice(r.pass.priceCents, r.pass.currency) }}</p>
            </td>
            <td :class="t.td">
              <Badge :tone="passStatusTone[r.pass.status]">{{ passStatusLabels[r.pass.status] }}</Badge>
              <p class="mt-0.5 text-xs text-slate-500 group-data-[stacked]/passes:ml-1.5 group-data-[stacked]/passes:inline">{{ stateDetail(r.pass) }}</p>
            </td>
            <td v-if="club" :class="t.td" class="text-slate-700">
              <span :class="t.label">Dado por: </span>{{ r.givenByCoach ?? 'El club' }}
            </td>
            <td :class="[t.td, t.actions]">
              <div class="inline-flex gap-1.5">
                <button v-if="r.pass.status === 'Pending'" type="button" class="btn-ghost btn-sm" :title="`Copiar el enlace para canjear ${r.pass.code}`" @click="copy(passLink(r.pass.code), r.pass.id)">
                  <Icon icon="link" class="mr-1.5 h-3 w-3" />{{ copied === r.pass.id ? 'Copiado ✓' : 'Enlace' }}
                </button>
                <button
                  v-if="revocable(r.pass)"
                  type="button"
                  class="btn-ghost-danger btn-sm"
                  v-busy="busy === r.pass.id"
                  :disabled="busy !== null"
                  @click="revoke(r)"
                >
                  Revocar
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </FitBox>
  </div>
</template>
