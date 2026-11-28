<script setup lang="ts">
import { computed } from 'vue';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import { useSort } from '@/composables/useSort';
import type { ClubPayoutDto, ClubPayoutsDto, PassMovementDto } from '@/types/api';
import { formatDate, formatKickoff, formatMoney } from '@/utils/format';
import {
  bankAccount,
  movementKindLabels,
  movementKindTone,
  payoutAccountLabels,
  payoutAccountTone,
  payoutStatusLabels,
  payoutStatusTone,
  signedMoney,
} from '@/components/passes/passes';

/** Pestaña «Cobros» de «Pases del club»: la cuenta de cobro, cada cobro con cómo va y los movimientos del saldo. */
const props = defineProps<{ data: ClubPayoutsDto; busy: boolean }>();
const emit = defineEmits<{ onboard: [] }>();

const money = (cents: number) => formatMoney(cents, props.data.currency);

const payouts = computed(() => props.data.payouts);
type PayoutSortKey = 'date' | 'amount' | 'status';
const { sorted: sortedPayouts, sortBy: sortPayouts, state: payoutSortState } = useSort<ClubPayoutDto, PayoutSortKey>(
  payouts,
  { date: (p) => Date.parse(p.requestedAt), amount: (p) => p.amountCents, status: (p) => payoutStatusLabels[p.status] },
  'date',
  { ascendingFirst: ['status'] },
);

const movements = computed(() => props.data.movements);
type MovementSortKey = 'date' | 'kind' | 'amount' | 'balance';
const { sorted: sortedMovements, sortBy: sortMovements, state: movementSortState } = useSort<PassMovementDto, MovementSortKey>(
  movements,
  {
    date: (m) => Date.parse(m.occurredAt),
    kind: (m) => movementKindLabels[m.kind],
    amount: (m) => m.clubCents,
    balance: (m) => m.balanceAfterCents,
  },
  'date',
  { ascendingFirst: ['kind'] },
);

function arrivalText(p: ClubPayoutDto) {
  if (p.status === 'Paid' && p.paidAt) return `Llegó el ${formatDate(p.paidAt)}`;
  if (p.status === 'Failed') return p.failureReason ? `Volvió al saldo: ${p.failureReason}` : 'Volvió al saldo';
  if (p.expectedArrivalAt) return `Prevista el ${formatDate(p.expectedArrivalAt)}`;
  return 'Esperando a la pasarela';
}
</script>

<template>
  <div class="space-y-6">
    <section class="card">
      <h2 class="font-semibold text-slate-900">Cuenta de cobro</h2>
      <template v-if="!data.account">
        <p class="mt-1 text-sm text-slate-600">
          Todavía no la habéis dado de alta. El club pone su CIF y su cuenta bancaria en la pasarela de pagos, no en Tercer Tiempo.
        </p>
        <button type="button" class="btn-primary mt-3" v-busy="busy" :disabled="busy" @click="emit('onboard')">
          <Icon icon="building-columns" class="mr-1.5 h-3.5 w-3.5" />Dar de alta la cuenta de cobro
        </button>
      </template>
      <template v-else>
        <dl class="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 text-sm min-[420px]:grid-cols-3">
          <div>
            <dt class="text-xs text-slate-500">Estado</dt>
            <dd class="mt-0.5"><Badge :tone="payoutAccountTone[data.account.status]">{{ payoutAccountLabels[data.account.status] }}</Badge></dd>
          </div>
          <div>
            <dt class="text-xs text-slate-500">Cuenta bancaria</dt>
            <dd class="mt-0.5 font-figures tabular-nums text-slate-900">{{ data.account.bankLast4 ? `•••• ${data.account.bankLast4}` : 'Sin indicar' }}</dd>
          </div>
          <div v-if="data.account.activatedAt">
            <dt class="text-xs text-slate-500">Activa desde</dt>
            <dd class="mt-0.5 text-slate-900">{{ formatDate(data.account.activatedAt) }}</dd>
          </div>
        </dl>
        <button v-if="data.account.status !== 'Active'" type="button" class="btn-secondary btn-sm mt-3" v-busy="busy" :disabled="busy" @click="emit('onboard')">
          Completar el alta
        </button>
      </template>

      <ul class="mt-4 list-disc space-y-1 border-t border-line pl-4 pt-3 text-xs text-slate-500">
        <li>De cada pase vendido, el {{ data.clubSharePercent }} % se suma al saldo del club en el momento de la venta.</li>
        <li>«Cobrar» manda todo el saldo de una vez, a partir de {{ money(data.minPayoutCents) }}. Suele llegar en unos días laborables.</li>
        <li>
          Si el saldo pasa {{ data.autoPayoutDays }} días sin cobrarse, la app lo manda sola a la cuenta de cobro<template v-if="data.autoPayoutOn">
            (ahora, el {{ formatDate(data.autoPayoutOn) }})</template>.
        </li>
        <li>El número de cuenta y los datos fiscales del club los guarda la pasarela de pagos: aquí solo se ven los últimos cuatro dígitos.</li>
      </ul>
      <Alert v-if="data.simulated" kind="info" class="mt-3">
        Pasarela de cobros de prueba: la cuenta bancaria es ficticia y los cobros no mueven dinero de verdad.
      </Alert>
    </section>

    <section class="card">
      <h2 class="font-semibold text-slate-900">Cobros</h2>
      <p v-if="data.payouts.length === 0" class="mt-1 text-sm text-slate-500">Todavía no habéis cobrado nada.</p>
      <div v-else class="mt-2 overflow-x-auto">
        <table class="min-w-full text-sm">
          <thead class="text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <SortHeader class="py-2 pr-3 text-left" label="Fecha" title="Cuándo se pidió" v-bind="payoutSortState('date')" @sort="sortPayouts('date')" />
              <SortHeader class="px-2 py-2 text-right" label="Importe" v-bind="payoutSortState('amount')" @sort="sortPayouts('amount')" />
              <SortHeader class="px-2 py-2 text-left" label="Estado" v-bind="payoutSortState('status')" @sort="sortPayouts('status')" />
              <th class="hidden px-2 py-2 text-left sm:table-cell">Cómo</th>
              <th class="py-2 pl-2 text-left">Llegada</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="p in sortedPayouts" :key="p.id">
              <td class="py-2 pr-3 whitespace-nowrap text-slate-600">{{ formatKickoff(p.requestedAt) }}</td>
              <td class="px-2 py-2 text-right font-semibold whitespace-nowrap tabular-nums text-slate-900">{{ money(p.amountCents) }}</td>
              <td class="px-2 py-2"><Badge :tone="payoutStatusTone[p.status]">{{ payoutStatusLabels[p.status] }}</Badge></td>
              <td class="hidden px-2 py-2 text-slate-700 sm:table-cell">
                {{ p.automatic ? 'Automático' : 'Al pulsar «Cobrar»' }}
                <span class="block text-xs text-slate-500">a {{ bankAccount(p.bankLast4) }}</span>
              </td>
              <td class="py-2 pl-2 text-xs text-slate-600">{{ arrivalText(p) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <h2 class="font-semibold text-slate-900">Movimientos del saldo</h2>
      <p class="mt-1 text-xs text-slate-500">
        Cada venta suma la parte del club, cada cobro resta lo que se manda al banco y un cobro devuelto vuelve al saldo.
      </p>
      <p v-if="data.movements.length === 0" class="mt-3 text-sm text-slate-500">Todavía no hay movimientos.</p>
      <div v-else class="mt-2 overflow-x-auto">
        <table class="min-w-full text-sm">
          <thead class="text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <SortHeader class="py-2 pr-3 text-left" label="Fecha" v-bind="movementSortState('date')" @sort="sortMovements('date')" />
              <SortHeader class="px-2 py-2 text-left" label="Tipo" v-bind="movementSortState('kind')" @sort="sortMovements('kind')" />
              <th class="px-2 py-2 text-left">Concepto</th>
              <SortHeader class="px-2 py-2 text-right" label="Importe" title="Lo que suma o resta al saldo" v-bind="movementSortState('amount')" @sort="sortMovements('amount')" />
              <SortHeader class="py-2 pl-2 pr-1 text-right" label="Saldo" title="Saldo tras el movimiento" v-bind="movementSortState('balance')" @sort="sortMovements('balance')" />
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="m in sortedMovements" :key="m.id">
              <td class="py-2 pr-3 whitespace-nowrap text-slate-600">{{ formatKickoff(m.occurredAt) }}</td>
              <td class="px-2 py-2"><Badge :tone="movementKindTone[m.kind]">{{ movementKindLabels[m.kind] }}</Badge></td>
              <td class="min-w-48 px-2 py-2">
                <p class="text-slate-900">{{ m.description }}</p>
                <p v-if="m.kind === 'Sale'" class="text-xs text-slate-500">
                  {{ m.actor ?? 'Comprador' }} pagó {{ money(m.grossCents) }} · gestión de la plataforma {{ money(m.platformCents) }}
                </p>
                <p v-else-if="m.kind === 'Payout' && m.payoutStatus" class="text-xs text-slate-500">{{ payoutStatusLabels[m.payoutStatus] }}</p>
              </td>
              <td class="px-2 py-2 text-right whitespace-nowrap tabular-nums" :class="m.clubCents >= 0 ? 'text-success' : 'text-slate-700'">
                {{ signedMoney(m.clubCents, m.currency) }}
              </td>
              <td class="py-2 pl-2 pr-1 text-right whitespace-nowrap tabular-nums text-slate-900">{{ money(m.balanceAfterCents) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="data.movements.length >= 200" class="mt-2 text-xs text-slate-500">Se ven los 200 últimos movimientos.</p>
    </section>
  </div>
</template>
