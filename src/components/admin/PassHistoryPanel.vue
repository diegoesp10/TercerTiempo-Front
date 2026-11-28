<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import { adminApi } from '@/api/admin';
import { ApiError, errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import SearchSelect from '@/components/ui/SearchSelect.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import Spinner from '@/components/ui/Spinner.vue';
import StatCard from '@/components/ui/StatCard.vue';
import { useSort } from '@/composables/useSort';
import type { HistoryClubDto, MatchDto, MatchPassStatus, PassHistoryDto, PassHistoryFilters, PassHistoryRowDto, PassTransactionRowDto, PassTransactionsDto } from '@/types/api';
import { formatDate, formatKickoff, formatMoney, passContents, passPrice, passStatusLabels, type Tone } from '@/utils/format';
import { movementKindLabels, movementKindTone, payoutStatusLabels, payoutStatusTone, providerLabel, signedMoney } from '@/components/passes/passes';

/**
 * «Histórico de pases» del administrador: todos los pases generados (quién, cómo y para quién, qué pasó con ellos y cómo
 * se pagaron) y el histórico interno de transacciones (ventas, cobros de los clubes y cobros devueltos, con el saldo de
 * cada club tras cada línea). Los dos se acotan por club y por días.
 */
const props = defineProps<{ token: string }>();
const emit = defineEmits<{ unauthorized: [] }>();

type View = 'passes' | 'transactions';
const view = ref<View>('passes');
const viewOptions = [
  { value: 'passes' as const, label: 'Pases generados' },
  { value: 'transactions' as const, label: 'Transacciones' },
];

const filters = reactive<PassHistoryFilters>({ clubId: null, from: null, to: null });
const invalidRange = computed(() => !!filters.from && !!filters.to && filters.to < filters.from);
const history = shallowRef<PassHistoryDto | null>(null);
const ledger = shallowRef<PassTransactionsDto | null>(null);
const clubs = shallowRef<HistoryClubDto[]>([]);
const clubOptions = computed(() => clubs.value.map((c) => ({ value: c.id, label: c.name })));
const loading = ref(false);
const error = ref<string | null>(null);

async function load() {
  if (invalidRange.value) return;
  loading.value = true;
  error.value = null;
  const current: PassHistoryFilters = { clubId: filters.clubId, from: filters.from || null, to: filters.to || null };
  try {
    if (view.value === 'passes') {
      history.value = await adminApi.passHistory(props.token, current);
      clubs.value = history.value.clubs;
    } else {
      ledger.value = await adminApi.passTransactions(props.token, current);
      clubs.value = ledger.value.clubs;
    }
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) emit('unauthorized');
    else error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}

watch(view, () => void load());
watch(() => [filters.clubId, filters.from, filters.to], () => void load());
onMounted(load);

const clearFilters = () => Object.assign(filters, { clubId: null, from: null, to: null });
const hasFilters = computed(() => !!(filters.clubId || filters.from || filters.to));
const fixture = (match: MatchDto) => `${match.homeTeam.name} - ${match.awayTeam.name}`;
const money = (cents: number, currency: string) => formatMoney(cents, currency);

// --- Pases generados ---
const passTone: Record<MatchPassStatus, Tone> = { Pending: 'blue', Redeemed: 'green', Revoked: 'slate', Expired: 'slate' };
const passRows = computed(() => history.value?.passes ?? []);
type PassSortKey = 'created' | 'club' | 'match' | 'price' | 'status' | 'paid';
const { sorted: sortedPasses, sortBy: sortPasses, state: passSortState } = useSort<PassHistoryRowDto, PassSortKey>(
  passRows,
  {
    created: (p) => Date.parse(p.createdAt),
    club: (p) => p.clubName,
    match: (p) => (p.match ? Date.parse(p.match.kickoffAt) : null),
    price: (p) => p.priceCents,
    status: (p) => passStatusLabels[p.status],
    paid: (p) => p.paidCents,
  },
  'created',
  { ascendingFirst: ['club', 'status'] },
);

function passOutcome(p: PassHistoryRowDto) {
  if (p.redeemedAt) return `${p.redeemedBy ?? 'Alguien'} · ${formatKickoff(p.redeemedAt)}`;
  if (p.revokedAt) return `Revocado el ${formatDate(p.revokedAt)}`;
  return p.status === 'Expired' ? `Caducó el ${formatDate(p.expiresAt)}` : `Se puede canjear hasta el ${formatDate(p.expiresAt)}`;
}

// --- Transacciones ---
const txRows = computed(() => ledger.value?.transactions ?? []);
type TxSortKey = 'date' | 'kind' | 'club' | 'gross' | 'clubCents' | 'platform' | 'balance';
const { sorted: sortedTx, sortBy: sortTx, state: txSortState } = useSort<PassTransactionRowDto, TxSortKey>(
  txRows,
  {
    date: (t) => Date.parse(t.occurredAt),
    kind: (t) => movementKindLabels[t.kind],
    club: (t) => t.clubName,
    gross: (t) => t.grossCents,
    clubCents: (t) => t.clubCents,
    platform: (t) => t.platformCents,
    balance: (t) => t.clubBalanceAfterCents,
  },
  'date',
  { ascendingFirst: ['kind', 'club'] },
);

function payoutNote(t: PassTransactionRowDto) {
  if (t.payoutStatus === 'Paid' && t.payoutPaidAt) return `Llegó el ${formatDate(t.payoutPaidAt)}`;
  if (t.payoutStatus === 'Failed' && t.payoutFailureReason) return t.payoutFailureReason;
  return null;
}
</script>

<template>
  <section class="space-y-6">
    <div class="card space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h2 class="font-semibold text-slate-900">Histórico de pases</h2>
          <p class="text-xs text-slate-500">
            Todo lo que queda guardado de los pases: cada pase generado y cómo se pagó, y el histórico interno de transacciones con
            el saldo de cada club.
          </p>
        </div>
        <button type="button" class="btn-ghost btn-sm" :disabled="loading" @click="load"><Icon icon="rotate-right" class="mr-1.5 h-3 w-3" />Actualizar</button>
      </div>
      <ChoiceToggle v-model="view" :options="viewOptions" label="Qué histórico" />
      <div class="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
        <label class="sm:w-40">
          <span class="label">Desde</span>
          <input v-model.lazy="filters.from" type="date" class="input" :max="filters.to ?? undefined" />
        </label>
        <label class="sm:w-40">
          <span class="label">Hasta</span>
          <input v-model.lazy="filters.to" type="date" class="input" :min="filters.from ?? undefined" :aria-invalid="invalidRange" />
        </label>
        <div class="col-span-2 min-w-0 sm:min-w-64 sm:flex-1">
          <span class="label">Club</span>
          <SearchSelect id="pass-history-club" placeholder="Todos los clubes" :model-value="filters.clubId" :options="clubOptions" clearable @update:model-value="filters.clubId = ($event as string | null)" />
        </div>
        <button v-if="hasFilters" type="button" class="btn-ghost btn-sm col-span-2 justify-self-start" @click="clearFilters">Quitar filtros</button>
      </div>
      <p v-if="invalidRange" class="text-xs text-danger">«Hasta» no puede ser antes que «Desde».</p>
    </div>

    <Alert v-if="error" kind="error">{{ error }}</Alert>

    <!-- Pases generados -->
    <template v-if="view === 'passes'">
      <Spinner v-if="loading && !history" />
      <template v-else-if="history">
        <div class="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Pases generados" :value="history.total" :hint="`${history.pending} sin canjear · ${history.revoked} revocados · ${history.expired} caducados`" />
          <StatCard label="Canjeados" :value="history.redeemed" :hint="`${history.sold} pagados`" />
          <StatCard label="Cobrado a compradores" :value="money(history.grossCents, history.currency)" :hint="`Para los clubes ${money(history.clubShareCents, history.currency)}`" />
          <StatCard label="Para la plataforma" :value="money(history.platformShareCents, history.currency)" accent />
        </div>

        <section class="card">
          <p v-if="history.passes.length === 0" class="text-sm text-slate-500">No hay pases con este filtro.</p>
          <div v-else class="overflow-x-auto">
            <table class="min-w-full text-sm">
              <thead class="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <SortHeader class="py-2 pr-3 text-left" label="Generado" v-bind="passSortState('created')" @sort="sortPasses('created')" />
                  <th class="px-2 py-2 text-left">Pase</th>
                  <SortHeader class="px-2 py-2 text-left" label="Club" v-bind="passSortState('club')" @sort="sortPasses('club')" />
                  <SortHeader class="px-2 py-2 text-left" label="Partido" title="Fecha del partido" v-bind="passSortState('match')" @sort="sortPasses('match')" />
                  <SortHeader class="px-2 py-2 text-right" label="Precio" v-bind="passSortState('price')" @sort="sortPasses('price')" />
                  <SortHeader class="px-2 py-2 text-left" label="Estado" v-bind="passSortState('status')" @sort="sortPasses('status')" />
                  <SortHeader class="py-2 pl-2 pr-1 text-right" label="Pago" title="Lo pagado y su reparto" v-bind="passSortState('paid')" @sort="sortPasses('paid')" />
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-for="p in sortedPasses" :key="p.id" class="align-top">
                  <td class="py-2 pr-3">
                    <p class="whitespace-nowrap text-slate-700">{{ formatKickoff(p.createdAt) }}</p>
                    <p class="text-xs text-slate-500">por {{ p.createdBy }}</p>
                  </td>
                  <td class="px-2 py-2">
                    <code class="font-figures tracking-widest text-slate-900">{{ p.code }}</code>
                    <p class="text-xs text-slate-500">{{ passContents(p.includesSheet, p.includesVideo, p.allowsDownload) }}</p>
                    <p v-if="p.fromRequest || p.recipient" class="text-xs text-slate-500">
                      <template v-if="p.fromRequest">De una solicitud</template><template v-if="p.fromRequest && p.recipient"> · </template><template v-if="p.recipient">para {{ p.recipient }}</template>
                    </p>
                  </td>
                  <td class="px-2 py-2">
                    <p class="text-slate-900">{{ p.clubName }}</p>
                    <p class="text-xs text-slate-500">{{ p.teamName }}</p>
                  </td>
                  <td class="min-w-40 px-2 py-2">
                    <template v-if="p.match">
                      <p class="text-slate-900">{{ fixture(p.match) }}</p>
                      <p class="text-xs text-slate-500">{{ formatKickoff(p.match.kickoffAt) }}</p>
                    </template>
                    <span v-else class="text-slate-400">—</span>
                  </td>
                  <td class="px-2 py-2 text-right whitespace-nowrap tabular-nums">{{ passPrice(p.priceCents, p.currency) }}</td>
                  <td class="min-w-40 px-2 py-2">
                    <Badge :tone="passTone[p.status]">{{ passStatusLabels[p.status] }}</Badge>
                    <p class="mt-0.5 text-xs text-slate-500">{{ passOutcome(p) }}</p>
                  </td>
                  <td class="py-2 pl-2 pr-1 text-right">
                    <template v-if="p.paidCents !== null">
                      <p class="whitespace-nowrap font-semibold tabular-nums text-slate-900">{{ money(p.paidCents, p.currency) }}</p>
                      <p class="whitespace-nowrap text-xs tabular-nums text-slate-500">
                        club {{ money(p.clubShareCents ?? 0, p.currency) }} · plataforma {{ money(p.platformShareCents ?? 0, p.currency) }}
                      </p>
                      <p class="text-xs text-slate-500">{{ providerLabel(p.provider) }}<template v-if="p.paymentReference"> · <span class="break-all font-figures">{{ p.paymentReference }}</span></template></p>
                    </template>
                    <span v-else class="text-xs text-slate-400">{{ p.priceCents === 0 ? 'Gratis' : 'Sin pagar' }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="history.total > history.passes.length" class="mt-3 text-xs text-slate-500">
            Se ven los {{ history.passes.length.toLocaleString('es-ES') }} más recientes de {{ history.total.toLocaleString('es-ES') }}: acota por club o por fechas para ver el resto.
          </p>
        </section>
      </template>
    </template>

    <!-- Transacciones -->
    <template v-else>
      <Spinner v-if="loading && !ledger" />
      <template v-else-if="ledger">
        <div class="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Ventas" :value="ledger.salesCount" :hint="`Cobrado a compradores ${money(ledger.grossCents, ledger.currency)}`" />
          <StatCard label="Para los clubes" :value="money(ledger.clubCreditCents, ledger.currency)" :hint="`Ya cobrado por ellos ${money(ledger.paidOutCents, ledger.currency)}`" />
          <StatCard label="Saldo sin cobrar" :value="money(ledger.pendingBalanceCents, ledger.currency)" :hint="`De camino al banco ${money(ledger.inTransitCents, ledger.currency)}`" />
          <StatCard label="Para la plataforma" :value="money(ledger.platformCents, ledger.currency)" accent />
        </div>

        <section class="card">
          <p v-if="ledger.transactions.length === 0" class="text-sm text-slate-500">No hay transacciones con este filtro.</p>
          <div v-else class="overflow-x-auto">
            <table class="min-w-full text-sm">
              <thead class="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <SortHeader class="py-2 pr-3 text-left" label="Fecha" v-bind="txSortState('date')" @sort="sortTx('date')" />
                  <SortHeader class="px-2 py-2 text-left" label="Tipo" v-bind="txSortState('kind')" @sort="sortTx('kind')" />
                  <SortHeader class="px-2 py-2 text-left" label="Club" v-bind="txSortState('club')" @sort="sortTx('club')" />
                  <th class="px-2 py-2 text-left">Concepto</th>
                  <SortHeader class="px-2 py-2 text-right" label="Bruto" title="Lo que pagó el comprador" v-bind="txSortState('gross')" @sort="sortTx('gross')" />
                  <SortHeader class="px-2 py-2 text-right" label="Club" title="Lo que suma o resta al saldo del club" v-bind="txSortState('clubCents')" @sort="sortTx('clubCents')" />
                  <SortHeader class="px-2 py-2 text-right" label="Plataforma" v-bind="txSortState('platform')" @sort="sortTx('platform')" />
                  <SortHeader class="px-2 py-2 text-right" label="Saldo" title="Saldo del club tras la línea" v-bind="txSortState('balance')" @sort="sortTx('balance')" />
                  <th class="py-2 pl-2 text-left">Pasarela</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-for="t in sortedTx" :key="t.id" class="align-top">
                  <td class="py-2 pr-3 whitespace-nowrap text-slate-700">{{ formatKickoff(t.occurredAt) }}</td>
                  <td class="px-2 py-2">
                    <Badge :tone="movementKindTone[t.kind]">{{ movementKindLabels[t.kind] }}</Badge>
                    <p v-if="t.kind === 'Payout' && t.payoutStatus" class="mt-1"><Badge :tone="payoutStatusTone[t.payoutStatus]">{{ payoutStatusLabels[t.payoutStatus] }}</Badge></p>
                  </td>
                  <td class="px-2 py-2 text-slate-900">{{ t.clubName }}</td>
                  <td class="min-w-48 px-2 py-2">
                    <p class="text-slate-900">{{ t.description }}</p>
                    <p v-if="t.passCode || t.actor" class="text-xs text-slate-500">
                      <template v-if="t.passCode">Pase <code class="font-figures tracking-widest">{{ t.passCode }}</code></template><template v-if="t.passCode && t.actor"> · </template><template v-if="t.actor">{{ t.actor }}</template>
                    </p>
                    <p v-if="payoutNote(t)" class="text-xs text-slate-500">{{ payoutNote(t) }}</p>
                  </td>
                  <td class="px-2 py-2 text-right whitespace-nowrap tabular-nums text-slate-700">{{ t.grossCents ? money(t.grossCents, t.currency) : '—' }}</td>
                  <td class="px-2 py-2 text-right whitespace-nowrap tabular-nums" :class="t.clubCents >= 0 ? 'text-success' : 'text-slate-700'">{{ signedMoney(t.clubCents, t.currency) }}</td>
                  <td class="px-2 py-2 text-right whitespace-nowrap tabular-nums text-slate-700">{{ t.platformCents ? money(t.platformCents, t.currency) : '—' }}</td>
                  <td class="px-2 py-2 text-right whitespace-nowrap tabular-nums font-semibold text-slate-900">{{ money(t.clubBalanceAfterCents, t.currency) }}</td>
                  <td class="py-2 pl-2 text-xs text-slate-500">
                    {{ providerLabel(t.provider) }}
                    <span v-if="t.reference ?? t.payoutReference" class="block break-all font-figures">{{ t.reference ?? t.payoutReference }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="ledger.total > ledger.transactions.length" class="mt-3 text-xs text-slate-500">
            Se ven las {{ ledger.transactions.length.toLocaleString('es-ES') }} más recientes de {{ ledger.total.toLocaleString('es-ES') }}: acota por club o por fechas para ver el resto.
          </p>
        </section>
      </template>
    </template>
  </section>
</template>
