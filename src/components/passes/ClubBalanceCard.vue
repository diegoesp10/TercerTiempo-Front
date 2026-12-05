<script setup lang="ts">
import { computed } from 'vue';
import Badge from '@/components/ui/Badge.vue';
import type { ClubPayoutsDto } from '@/types/api';
import { formatDate, formatMoney } from '@/utils/format';
import { bankAccount, payoutAccountLabels, payoutAccountTone } from '@/components/passes/passes';

/**
 * Saldo del club con los pases, arriba de todas las pestañas de «Pases del club»: lo acumulado, el botón «Cobrar» (o el
 * alta de la cuenta de cobro si aún no la hay) y lo que va de camino al banco.
 */
const props = defineProps<{ data: ClubPayoutsDto; busy: 'cobrar' | 'onboard' | null; showDetails: boolean }>();
const emit = defineEmits<{ cobrar: []; onboard: []; details: [] }>();

const money = (cents: number) => formatMoney(cents, props.data.currency);
const account = computed(() => props.data.account);
const active = computed(() => account.value?.status === 'Active');
const belowMinimum = computed(() => props.data.balanceCents < Math.max(1, props.data.minPayoutCents));
// Lo último que va de camino: cuándo se espera que llegue.
const arrival = computed(
  () =>
    props.data.payouts
      .filter((p) => p.status === 'InTransit' && p.expectedArrivalAt)
      .map((p) => p.expectedArrivalAt as string)
      .sort()
      .at(-1) ?? null,
);

const hint = computed(() => {
  if (!account.value) return 'Da de alta la cuenta bancaria del club en la pasarela de pagos para poner precio a los pases y cobrar lo acumulado. Hasta entonces, los pases solo pueden ser gratis.';
  if (account.value.status === 'Pending') return 'La pasarela de pagos está revisando la cuenta de cobro: en cuanto la active, podréis poner precio a los pases y cobrar.';
  if (account.value.status === 'Restricted') return 'La pasarela de pagos necesita más datos de la cuenta de cobro: hasta completarlos, los pases solo pueden ser gratis y no se puede cobrar.';
  if (props.data.balanceCents <= 0) return 'Cuando vendáis pases, la parte del club se va sumando aquí.';
  if (belowMinimum.value) return `Se puede cobrar a partir de ${money(props.data.minPayoutCents)}.`;
  return `Todo el saldo va de una vez a ${bankAccount(account.value.bankLast4)}.`;
});
</script>

<template>
  <section class="card" aria-labelledby="club-balance-title">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div class="min-w-0">
        <p id="club-balance-title" class="font-display text-2xs font-semibold uppercase tracking-[0.14em] text-slate-500">Saldo acumulado</p>
        <p class="mt-1.5 font-figures text-[2.1rem] font-extrabold leading-none tabular-nums text-slate-900">{{ money(data.balanceCents) }}</p>
        <p class="mt-2 text-xs text-slate-500">{{ hint }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button v-if="!account" type="button" class="btn-primary" v-busy="busy === 'onboard'" :disabled="busy !== null" @click="emit('onboard')">
          <Icon icon="building-columns" class="mr-1.5 h-3.5 w-3.5" />Dar de alta la cuenta de cobro
        </button>
        <template v-else>
          <button v-if="!active" type="button" class="btn-secondary" v-busy="busy === 'onboard'" :disabled="busy !== null" @click="emit('onboard')">
            Completar el alta
          </button>
          <button type="button" class="btn-primary" v-busy="busy === 'cobrar'" :disabled="busy !== null || !active || belowMinimum" @click="emit('cobrar')">
            <Icon icon="money-bill-transfer" class="mr-1.5 h-3.5 w-3.5" />Cobrar
          </button>
        </template>
      </div>
    </div>

    <div class="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-3 text-xs">
      <dl class="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div v-if="account" class="flex items-center gap-1.5">
          <dt class="text-slate-500">Cuenta de cobro</dt>
          <dd class="flex items-center gap-1.5 text-slate-800">
            <Badge :tone="payoutAccountTone[account.status]">{{ payoutAccountLabels[account.status] }}</Badge>
            <span v-if="account.bankLast4" class="font-figures tabular-nums">•••• {{ account.bankLast4 }}</span>
          </dd>
        </div>
        <div v-if="data.inTransitCents > 0" class="flex flex-wrap gap-x-1.5">
          <dt class="text-slate-500">De camino al banco</dt>
          <dd class="tabular-nums text-slate-800">{{ money(data.inTransitCents) }}<template v-if="arrival"> · llega hacia el {{ formatDate(arrival) }}</template></dd>
        </div>
        <div class="flex gap-1.5">
          <dt class="text-slate-500">Cobrado</dt>
          <dd class="tabular-nums text-slate-800">{{ money(data.paidOutCents) }}</dd>
        </div>
        <div v-if="data.autoPayoutOn" class="flex flex-wrap gap-x-1.5">
          <dt class="text-slate-500">Si no lo cobras</dt>
          <dd class="text-slate-800">sale solo el {{ formatDate(data.autoPayoutOn) }}</dd>
        </div>
      </dl>
      <button v-if="showDetails" type="button" class="btn-ghost btn-sm ml-auto" @click="emit('details')">Ver cobros y movimientos</button>
    </div>
    <p v-if="data.simulated" class="mt-2 text-2xs text-slate-500">Pasarela de cobros de prueba: no se mueve dinero de verdad.</p>
  </section>
</template>
