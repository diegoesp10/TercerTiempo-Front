<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import type { ChoiceOption } from '@/components/ui/choice';
import { confirmDialog } from '@/composables/useConfirm';
import { useAuthStore } from '@/stores/auth';
import type { BillingInterval, IndividualLicenseDto, LicensePriceDto, LicensingCatalogDto } from '@/types/api';
import { billingIntervalLabels, billingIntervalSuffix, formatDate, formatPrice, individualLicenseLabels, licenseStatusLabels, licenseStatusTone } from '@/utils/format';

/**
 * Licencia individual del jugador o del entrenador: sus herramientas propias (seguimiento y, el entrenador, biblioteca,
 * planificación y previas) cuando no le cubre la de un club. Sin sesión, los dos precios y el alta sin club; con cuenta
 * de jugador o de entrenador, su licencia: la prueba, contratarla, la facturación y la renovación.
 */
const props = defineProps<{ catalog: LicensingCatalogDto }>();
const auth = useAuthStore();
const router = useRouter();

const license = ref<IndividualLicenseDto | null>(null);
const covered = ref(false);
const loaded = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);
const notice = ref<string | null>(null);

const holder = computed<'Player' | 'Coach' | null>(() => (auth.isPlayer ? 'Player' : auth.isCoach ? 'Coach' : null));

async function load() {
  license.value = null;
  covered.value = false;
  loaded.value = false;
  if (!holder.value) return;
  try {
    const status = await api.licensing.status();
    license.value = status.individual;
    covered.value = status.individual?.coveredByClub ?? status.licensed;
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    loaded.value = true;
  }
}
watch([() => auth.isAuthenticated, () => auth.account?.type, () => auth.isIndependent], () => void load(), { immediate: true });

const money = (cents: number) => formatPrice(cents, props.catalog.currency);
const priceOf = (h: 'Player' | 'Coach'): LicensePriceDto => (h === 'Player' ? props.catalog.individualPlayer : props.catalog.individualCoach);
const cents = (price: LicensePriceDto, billing: BillingInterval) => (billing === 'Yearly' ? price.yearlyPriceCents : price.monthlyPriceCents);

const plans = computed(() => [
  {
    holder: 'Player' as const,
    title: 'Jugador sin club',
    icon: 'user',
    lines: ['Sigue equipos y jugadores', 'Sus próximos partidos y sus números oficiales', 'Tus notas, que solo ves tú', 'Pide pases como cualquier cuenta'],
  },
  {
    holder: 'Coach' as const,
    title: 'Entrenador sin club',
    icon: 'clipboard-list',
    lines: ['Tu biblioteca de ejercicios', 'Tu agenda: tus sesiones en un calendario propio', 'La previa de cualquier partido', 'Seguimiento de equipos y jugadores con tus notas'],
  },
]);

// --- La de la cuenta
const interval = ref<BillingInterval>('Monthly');
const price = computed(() => (holder.value ? priceOf(holder.value) : null));
// Lo que se ahorra al año frente a pagar mes a mes, en meses enteros.
const freeMonths = computed(() => {
  const p = price.value;
  if (!p || p.monthlyPriceCents <= 0) return 0;
  return Math.floor((p.monthlyPriceCents * 12 - p.yearlyPriceCents) / p.monthlyPriceCents + 0.01);
});
const intervalOptions = computed<ChoiceOption<BillingInterval>[]>(() =>
  (['Monthly', 'Yearly'] as const).map((value) => ({
    value,
    label: price.value ? `${billingIntervalLabels[value]} · ${money(cents(price.value, value))}${billingIntervalSuffix[value]}` : billingIntervalLabels[value],
    badge: value === 'Yearly' && freeMonths.value >= 1 ? (freeMonths.value === 1 ? '1 mes gratis' : `${freeMonths.value} meses gratis`) : undefined,
  })),
);
const subscribed = computed(() => !!license.value && license.value.contracted && license.value.status !== 'Expired');
const upcoming = computed(() => license.value?.nextInterval ?? license.value?.interval ?? null);
const otherInterval = computed<BillingInterval>(() => (upcoming.value === 'Yearly' ? 'Monthly' : 'Yearly'));

async function contract() {
  busy.value = true;
  error.value = null;
  try {
    const session = await api.licensing.beginMyCheckout(interval.value);
    if (/^https?:\/\//.test(session.url)) window.location.assign(session.url);
    else await router.push(session.url);
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}

async function run(action: () => Promise<IndividualLicenseDto>, done: string) {
  busy.value = true;
  error.value = null;
  notice.value = null;
  try {
    license.value = await action();
    notice.value = done;
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}

async function changeInterval() {
  const l = license.value;
  if (!l || !price.value) return;
  const next = otherInterval.value;
  const ok = await confirmDialog({
    title: `Pasar a facturación ${billingIntervalLabels[next].toLowerCase()}`,
    message: l.renewsOn
      ? `Se aplica en la próxima renovación, el ${formatDate(l.renewsOn)}: ese día se cobrarán ${money(cents(price.value, next))}.`
      : `La próxima renovación será de ${money(cents(price.value, next))}.`,
    confirmLabel: 'Cambiar facturación',
  });
  if (ok) await run(() => api.licensing.changeMyRenewal(next), `Listo: la facturación pasa a ${billingIntervalLabels[next].toLowerCase()}.`);
}

async function cancelRenewal() {
  const l = license.value;
  if (!l) return;
  // Con club, las herramientas siguen después de esa fecha: las cubre la licencia del club, no la individual.
  const ok = await confirmDialog({
    title: 'Cancelar la renovación',
    message: covered.value
      ? `Tu licencia individual vale hasta el ${formatDate(l.validUntil)} y no se renueva. Mientras sigas en un equipo con licencia, tus herramientas siguen incluidas en la de tu club.`
      : `Mantienes tus herramientas hasta el ${formatDate(l.validUntil)}; después se guardan sin borrarse y puedes volver cuando quieras.`,
    confirmLabel: 'Cancelar la renovación',
    danger: true,
  });
  if (ok) await run(() => api.licensing.cancelMyRenewal(), 'Renovación cancelada: no se cobrará nada más.');
}

async function resumeRenewal() {
  await run(() => api.licensing.resumeMyRenewal(), 'Renovación reanudada.');
}
</script>

<template>
  <!-- Sin sesión: los dos precios y el alta sin club -->
  <section v-if="!auth.isAuthenticated">
    <h2 class="text-center text-2xl font-bold text-slate-900">¿Sin club? También</h2>
    <p class="mx-auto mt-2 max-w-2xl text-center text-sm text-slate-500">
      Jugadores y entrenadores pueden darse de alta por su cuenta, sin pertenecer a ningún club: un mes gratis, sin tarjeta, y
      después su licencia individual. Nunca ven nada interno de un club; cuando entren en uno, les cubre la del club.
    </p>
    <div class="mt-6 grid gap-4 sm:grid-cols-2">
      <article v-for="plan in plans" :key="plan.holder" class="card flex flex-col">
        <p class="flex items-center gap-2 font-semibold text-slate-900"><Icon :icon="plan.icon" class="h-4 w-4 text-brand-500" />{{ plan.title }}</p>
        <p class="mt-2 text-2xl font-bold tabular-nums text-slate-900">
          {{ money(priceOf(plan.holder).monthlyPriceCents) }}<span class="text-sm font-medium text-slate-500">/mes</span>
        </p>
        <p class="text-xs text-slate-500">o {{ money(priceOf(plan.holder).yearlyPriceCents) }} al año · IVA incluido</p>
        <ul class="mt-3 space-y-1.5 text-sm text-slate-600">
          <li v-for="line in plan.lines" :key="line" class="flex gap-2"><Icon icon="check" class="mt-1 h-3 w-3 shrink-0 text-success" />{{ line }}</li>
        </ul>
        <RouterLink :to="{ name: 'register', query: { sinclub: '1', tipo: plan.holder === 'Player' ? 'jugador' : 'entrenador' } }" class="btn-secondary mt-4 w-full">
          Empieza gratis un mes
        </RouterLink>
      </article>
    </div>
  </section>

  <!-- Jugador o entrenador: su licencia -->
  <section v-else-if="holder && loaded" class="card">
    <div class="flex flex-wrap items-center gap-3">
      <div class="min-w-0 flex-1">
        <p class="eyebrow">Tu licencia</p>
        <h2 class="mt-1 text-lg font-bold text-slate-900">{{ individualLicenseLabels[holder] }}</h2>
      </div>
      <Badge v-if="covered" tone="green">Te cubre tu club</Badge>
      <Badge v-else-if="license" :tone="licenseStatusTone[license.status]">{{ licenseStatusLabels[license.status] }}</Badge>
    </div>

    <Alert v-if="notice" kind="success" class="mt-3">{{ notice }}</Alert>
    <Alert v-if="error" kind="error" class="mt-3">{{ error }}</Alert>

    <template v-if="covered">
      <p class="mt-3 text-sm text-slate-600">
        Ahora te cubre la licencia de tu club: tus herramientas propias van incluidas mientras sigas en un equipo con licencia. Si
        un día te quedas sin club, tu {{ individualLicenseLabels[holder].toLowerCase() }} cuesta {{ money(priceOf(holder).monthlyPriceCents) }}/mes
        o {{ money(priceOf(holder).yearlyPriceCents) }}/año.
      </p>
      <!-- La individual que ya tenía contratada sigue renovándose: mientras le cubra el club no la necesita y puede pararla. -->
      <template v-if="subscribed && license?.autoRenew">
        <p class="mt-2 text-sm text-slate-600">
          Tu licencia individual sigue contratada y se renueva el <strong class="text-slate-900">{{ formatDate(license.renewsOn ?? license.validUntil) }}</strong>
          por {{ money(license.renewalPriceCents ?? 0) }}. Mientras te cubra tu club no la necesitas: si cancelas la renovación no se
          cobra nada más y la tuya sigue valiendo hasta el {{ formatDate(license.validUntil) }}.
        </p>
        <div class="mt-4 flex flex-wrap gap-2">
          <button type="button" class="btn-ghost-danger" :disabled="busy" @click="cancelRenewal">Cancelar la renovación</button>
        </div>
      </template>
    </template>

    <template v-else>
      <p v-if="license" class="mt-3 text-sm text-slate-600">
        <template v-if="license.status === 'Expired'">Caducó el {{ formatDate(license.validUntil) }}. Lo que tenías se conserva: vuelve en cuanto la contrates.</template>
        <template v-else-if="!license.contracted">
          Prueba gratis hasta el <strong class="text-slate-900">{{ formatDate(license.validUntil) }}</strong>
          ({{ license.daysLeft === 1 ? 'queda 1 día' : `quedan ${license.daysLeft} días` }}). Si la contratas ahora no pierdes ni un día: el primer cobro llega cuando acaba.
        </template>
        <template v-else-if="license.autoRenew && license.renewsOn">
          {{ billingIntervalLabels[license.interval!] }} · se renueva el <strong class="text-slate-900">{{ formatDate(license.renewsOn) }}</strong>
          por {{ money(license.renewalPriceCents ?? 0) }}<template v-if="license.nextInterval && license.nextInterval !== license.interval"> (pasa a {{ billingIntervalLabels[license.nextInterval].toLowerCase() }})</template>.
        </template>
        <template v-else>Renovación cancelada: tienes tus herramientas hasta el <strong class="text-slate-900">{{ formatDate(license.validUntil) }}</strong>.</template>
      </p>

      <div v-if="!subscribed" class="mt-4 space-y-3">
        <ChoiceToggle v-model="interval" :options="intervalOptions" label="Facturación" min-item="12rem" />
        <button type="button" class="btn-primary" v-busy="busy" :disabled="busy" @click="contract">
          {{ license?.status === 'Expired' ? 'Renovar mi licencia' : 'Contratar mi licencia' }}
        </button>
      </div>
      <div v-else class="mt-4 flex flex-wrap gap-2">
        <template v-if="license?.autoRenew">
          <button type="button" class="btn-secondary" :disabled="busy" @click="changeInterval">Pasar a {{ billingIntervalLabels[otherInterval].toLowerCase() }}</button>
          <button type="button" class="btn-ghost-danger" :disabled="busy" @click="cancelRenewal">Cancelar la renovación</button>
        </template>
        <button v-else type="button" class="btn-primary" v-busy="busy" :disabled="busy" @click="resumeRenewal">Reanudar la renovación</button>
      </div>
    </template>
  </section>
</template>
