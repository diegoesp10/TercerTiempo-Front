<script setup lang="ts">
import { computed, reactive, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import ResponsiveTabs from '@/components/ui/ResponsiveTabs.vue';
import Spinner from '@/components/ui/Spinner.vue';
import StatCard from '@/components/ui/StatCard.vue';
import { confirmDialog } from '@/composables/useConfirm';
import { useSort } from '@/composables/useSort';
import { useAlertsStore } from '@/stores/alerts';
import { useAuthStore } from '@/stores/auth';
import type { ClubPassPricesDto, ClubPassRequestDto, ClubPayoutsDto, GivenPassesDto, MatchPassPriceDto, PassEarningsDto, PassSaleDto } from '@/types/api';
import { formatKickoff, formatMoney, passContents, passPrice, passRequestStatusLabels } from '@/utils/format';
import { bankAccount, centsToEuros, eurosToCents, fixture, freeOnlyReason, passRequestTone } from '@/components/passes/passes';
import ClubBalanceCard from '@/components/passes/ClubBalanceCard.vue';
import ClubPayoutsTab from '@/components/passes/ClubPayoutsTab.vue';
import GivenPassesTable from '@/components/passes/GivenPassesTable.vue';
import PassGenerator from '@/components/passes/PassGenerator.vue';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

type Tab = 'solicitudes' | 'generados' | 'generar' | 'precios' | 'ventas' | 'cobros';
const tabs: { id: Tab; label: string; short?: string }[] = [
  { id: 'solicitudes', label: 'Solicitudes' },
  { id: 'generados', label: 'Generados' },
  { id: 'generar', label: 'Generar un pase', short: 'Generar' },
  { id: 'precios', label: 'Precios' },
  { id: 'ventas', label: 'Ventas' },
  { id: 'cobros', label: 'Cobros' },
];
const tab = computed<Tab>(() => tabs.find((t) => t.id === route.query.tab)?.id ?? 'solicitudes');
// Lo elegido en «Generar un pase» (plantilla y partido, en la dirección) se olvida al cambiar de pestaña.
const selectTab = (id: Tab) =>
  void router.replace({ query: { ...route.query, tab: id === 'solicitudes' ? undefined : id, plantilla: undefined, partido: undefined } });

const error = ref<string | null>(null);
const loading = ref(false);

// --- Solicitudes ---
const requests = shallowRef<ClubPassRequestDto[]>([]);
const pending = computed(() => requests.value.filter((r) => r.status === 'Pending'));
const decided = computed(() => requests.value.filter((r) => r.status !== 'Pending'));

interface ApproveForm { sheet: boolean; video: boolean; download: boolean; price: string; touched: boolean }
const approving = ref<string | null>(null);
const form = reactive<ApproveForm>({ sheet: true, video: false, download: false, price: '0', touched: false });
const busy = ref<string | null>(null);

const suggestedFor = (r: ClubPassRequestDto, sheet: boolean, video: boolean) =>
  (sheet ? r.sheetPriceCents : 0) + (video ? r.videoPriceCents : 0);

// Sin la cuenta de cobro activa, el pase de una solicitud solo puede ser gratis.
const approvePrice = (r: ClubPassRequestDto) => (freeOnly.value ? '0' : centsToEuros(suggestedFor(r, form.sheet, form.video)));

function startApprove(r: ClubPassRequestDto) {
  approving.value = r.id;
  form.sheet = r.wantsSheet;
  form.video = r.wantsVideo && r.hasVideo;
  form.download = false;
  form.touched = false;
  form.price = approvePrice(r);
}

watch(() => [form.sheet, form.video], () => {
  if (!form.video) form.download = false;
  const r = requests.value.find((x) => x.id === approving.value);
  if (r && !form.touched) form.price = approvePrice(r);
});

const formCents = computed(() => eurosToCents(form.price));
const formInvalid = computed(() => formCents.value === null || (!!freeOnly.value && formCents.value > 0));

async function approve(r: ClubPassRequestDto) {
  if (formInvalid.value || formCents.value === null || (!form.sheet && !form.video)) return;
  busy.value = r.id;
  error.value = null;
  try {
    await api.passes.approve(r.id, { includesSheet: form.sheet, includesVideo: form.video, allowsDownload: form.download, priceCents: formCents.value });
    approving.value = null;
    await loadRequests();
    void useAlertsStore().load();
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = null;
  }
}

async function reject(r: ClubPassRequestDto) {
  if (!(await confirmDialog({ title: 'Rechazar la solicitud', message: `${r.requesterName} verá que la has rechazado y podrá volver a pedirlo.`, confirmLabel: 'Rechazar', danger: true }))) return;
  busy.value = r.id;
  error.value = null;
  try {
    await api.passes.reject(r.id);
    await loadRequests();
    void useAlertsStore().load();
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = null;
  }
}

async function loadRequests() {
  requests.value = await api.passes.clubRequests();
}

// --- Generados: todos los pases de los equipos del club, con quién los dio y si los han canjeado ---
const given = shallowRef<GivenPassesDto | null>(null);

async function loadGiven() {
  given.value = await api.passes.given();
}

async function refreshGiven() {
  try {
    await loadGiven();
  } catch (e) {
    error.value = errorMessage(e);
  }
}

// --- Precios ---
const prices = shallowRef<ClubPassPricesDto | null>(null);
const defaults = reactive({ sheet: '0', video: '0' });
const onlyWithContent = ref(true);
const rowDrafts = reactive<Record<string, { sheet: string; video: string }>>({});
const rowKey = (m: MatchPassPriceDto) => `${m.squadId}:${m.matchId}`;

function fillPrices(data: ClubPassPricesDto) {
  prices.value = data;
  defaults.sheet = centsToEuros(data.sheetPriceCents);
  defaults.video = centsToEuros(data.videoPriceCents);
  for (const m of data.matches) {
    rowDrafts[rowKey(m)] = {
      sheet: m.sheetPriceCents === null ? '' : centsToEuros(m.sheetPriceCents),
      video: m.videoPriceCents === null ? '' : centsToEuros(m.videoPriceCents),
    };
  }
}

const matchRows = computed(() => (prices.value?.matches ?? []).filter((m) => !onlyWithContent.value || m.hasSheet || m.hasVideo));
// Los precios se escriben en la tabla: solo se ordena por el partido, y la fila conserva su clave al moverse.
const { sorted: sortedMatchRows, sortBy: sortMatchRows, state: matchRowSortState } = useSort<MatchPassPriceDto, 'match'>(
  matchRows,
  { match: (m) => Date.parse(m.match.kickoffAt) },
  'match',
);

// Vacío = el precio general del club.
const optionalCents = (text: string) => (text.trim() === '' ? null : eurosToCents(text));
// Sin la cuenta de cobro activa, ningún precio puede pasar de 0 (los que ya hubiera se pueden dejar o poner a 0).
const charged = (text: string) => !!freeOnly.value && (eurosToCents(text) ?? 0) > 0;
const rowBlocked = (m: MatchPassPriceDto) => {
  const d = rowDrafts[rowKey(m)];
  return !!d && (charged(d.sheet) || charged(d.video));
};
const rowInvalid = (m: MatchPassPriceDto) => {
  const d = rowDrafts[rowKey(m)];
  return !d || (d.sheet.trim() !== '' && eurosToCents(d.sheet) === null) || (d.video.trim() !== '' && eurosToCents(d.video) === null) || rowBlocked(m);
};
const rowChanged = (m: MatchPassPriceDto) => {
  const d = rowDrafts[rowKey(m)];
  return !!d && (optionalCents(d.sheet) !== m.sheetPriceCents || optionalCents(d.video) !== m.videoPriceCents);
};

const defaultsBlocked = computed(() => charged(defaults.sheet) || charged(defaults.video));
const defaultsInvalid = computed(() => eurosToCents(defaults.sheet) === null || eurosToCents(defaults.video) === null || defaultsBlocked.value);
const saved = ref<string | null>(null);

async function saveDefaults() {
  const sheet = eurosToCents(defaults.sheet);
  const video = eurosToCents(defaults.video);
  if (sheet === null || video === null) return;
  busy.value = 'defaults';
  error.value = null;
  try {
    fillPrices(await api.passes.setPrices(sheet, video));
    saved.value = 'defaults';
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = null;
  }
}

async function saveRow(m: MatchPassPriceDto) {
  const d = rowDrafts[rowKey(m)];
  if (!d || rowInvalid(m)) return;
  busy.value = rowKey(m);
  error.value = null;
  try {
    // Solo se sustituye la fila guardada: lo que se esté escribiendo en otras filas no se pierde.
    const updated = await api.passes.setMatchPrice(m.squadId, m.matchId, optionalCents(d.sheet), optionalCents(d.video));
    if (prices.value) prices.value = { ...prices.value, matches: prices.value.matches.map((x) => (rowKey(x) === rowKey(m) ? updated : x)) };
    rowDrafts[rowKey(updated)] = {
      sheet: updated.sheetPriceCents === null ? '' : centsToEuros(updated.sheetPriceCents),
      video: updated.videoPriceCents === null ? '' : centsToEuros(updated.videoPriceCents),
    };
    saved.value = rowKey(m);
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = null;
  }
}

// --- Ventas ---
const earnings = shallowRef<PassEarningsDto | null>(null);
const sales = computed(() => earnings.value?.recent ?? []);
type SaleSortKey = 'date' | 'match' | 'buyer' | 'amount' | 'club' | 'platform';
const { sorted: sortedSales, sortBy: sortSales, state: saleSortState } = useSort<PassSaleDto, SaleSortKey>(
  sales,
  {
    date: (s) => Date.parse(s.paidAt),
    match: (s) => (s.match ? Date.parse(s.match.kickoffAt) : null),
    buyer: (s) => s.buyer,
    amount: (s) => s.amountCents,
    club: (s) => s.clubShareCents,
    platform: (s) => s.platformShareCents,
  },
  'date',
  { ascendingFirst: ['buyer'] },
);

// --- Saldo y cobros ---
const payouts = shallowRef<ClubPayoutsDto | null>(null);
const payoutBusy = ref<'cobrar' | 'onboard' | null>(null);
const payoutNotice = ref<string | null>(null);
// Sin la cuenta de cobro activa, los pases del club solo pueden ser gratis (null: puede poner precio, o aún no se sabe).
const freeOnly = computed(() => (payouts.value ? freeOnlyReason(payouts.value.account) : null));

async function loadPayouts() {
  payouts.value = await api.passes.payouts();
}

async function onboard() {
  payoutBusy.value = 'onboard';
  error.value = null;
  try {
    const { url } = await api.passes.startPayoutAccount();
    // La pasarela de verdad abre su propia página de alta (y vuelve aquí al acabar); la de prueba vuelve directa a «Cobros».
    if (/^https?:\/\//i.test(url)) {
      window.location.assign(url);
      return;
    }
    await router.push(url);
    await loadPayouts();
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    payoutBusy.value = null;
  }
}

async function cobrar() {
  const data = payouts.value;
  if (!data?.account) return;
  const amount = formatMoney(data.balanceCents, data.currency);
  const to = bankAccount(data.account.bankLast4);
  const confirmed = await confirmDialog({
    title: 'Cobrar lo acumulado',
    message: `Se mandarán ${amount} a ${to} del club. Suele llegar en unos días laborables y lo verás en «Cobros».${
      data.simulated ? ' Es la pasarela de prueba: no se mueve dinero de verdad.' : ''
    }`,
    confirmLabel: `Cobrar ${amount}`,
  });
  if (!confirmed) return;
  payoutBusy.value = 'cobrar';
  error.value = null;
  payoutNotice.value = null;
  try {
    payouts.value = await api.passes.requestPayout();
    payoutNotice.value = `Cobro pedido: ${amount} van de camino a ${to}.`;
  } catch (e) {
    error.value = errorMessage(e);
    // Un rechazo devuelve el importe al saldo: se vuelve a leer para que se vea tal cual quedó.
    void loadPayouts().catch(() => undefined);
  } finally {
    payoutBusy.value = null;
  }
}

async function load() {
  if (!auth.isClub) return;
  loading.value = true;
  error.value = null;
  try {
    // El saldo va arriba en todas las pestañas: se carga con la primera que se abre y se refresca al entrar en «Cobros».
    const balance = tab.value === 'cobros' || !payouts.value ? loadPayouts() : null;
    if (tab.value === 'solicitudes') await loadRequests();
    else if (tab.value === 'generados') await loadGiven();
    else if (tab.value === 'precios') fillPrices(await api.passes.prices());
    else if (tab.value === 'ventas') earnings.value = await api.passes.earnings();
    await balance;
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}

watch(tab, () => { saved.value = null; void load(); }, { immediate: true });
</script>

<template>
  <div>
    <PageHeader title="Pases del club" subtitle="Quién ve el acta interna y el vídeo de vuestros partidos sin ser de la plantilla: las solicitudes, los pases que habéis dado (y si los han canjeado), generar uno, los precios, lo vendido y lo que tenéis por cobrar." />
    <div class="-mt-2 mb-4 flex justify-end">
      <RouterLink :to="{ name: 'my-passes' }" class="btn-ghost btn-sm"><Icon icon="ticket" class="mr-1.5 h-3 w-3" />Pases que habéis canjeado de otros clubes</RouterLink>
    </div>

    <Alert v-if="!auth.isClub" kind="warning">Solo las cuentas de club gestionan los pases y sus precios.</Alert>

    <template v-else>
      <ClubBalanceCard
        v-if="payouts"
        :data="payouts"
        :busy="payoutBusy"
        :show-details="tab !== 'cobros'"
        class="mb-4"
        @cobrar="cobrar"
        @onboard="onboard"
        @details="selectTab('cobros')"
      />
      <Alert v-if="payoutNotice" kind="success" class="mb-4">{{ payoutNotice }}</Alert>

      <ResponsiveTabs
        :items="tabs.map((item) => ({ key: item.id, label: item.label, short: item.short, count: item.id === 'solicitudes' && pending.length ? pending.length : null }))"
        :model-value="tab"
        label="Pases del club"
        class="mb-4"
        @update:model-value="(key) => selectTab(key as Tab)"
      />

      <Alert v-if="error" kind="error" class="mb-4">{{ error }}</Alert>
      <Spinner v-if="loading" />

      <!-- Solicitudes -->
      <template v-else-if="tab === 'solicitudes'">
        <section class="card">
          <h2 class="font-semibold text-slate-900">Pendientes</h2>
          <p class="mt-1 text-xs text-slate-500">
            Llegan de partidos jugados de vuestras plantillas abiertas a solicitudes. Al aprobar una se genera un pase que
            solo puede canjear quien la pidió; tú decides qué incluye y a qué precio.
          </p>
          <p v-if="pending.length === 0" class="mt-3 text-sm text-slate-500">No hay solicitudes pendientes.</p>
          <ul v-else class="mt-3 divide-y divide-slate-100">
            <li v-for="r in pending" :key="r.id" class="py-3 text-sm">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="font-medium text-slate-900">{{ r.requesterName }} pide {{ passContents(r.wantsSheet, r.wantsVideo).toLowerCase() }}</p>
                  <p class="text-xs text-slate-500">{{ fixture(r.match) }} · {{ r.teamName }} · {{ formatKickoff(r.createdAt) }}</p>
                  <p v-if="r.message" class="mt-1 rounded bg-surface-2 px-2 py-1 text-xs text-slate-700">«{{ r.message }}»</p>
                </div>
                <div v-if="approving !== r.id" class="flex gap-2">
                  <button type="button" class="btn-primary btn-sm" @click="startApprove(r)">Aprobar…</button>
                  <button type="button" class="btn-ghost-danger btn-sm" v-busy="busy === r.id" :disabled="busy === r.id" @click="reject(r)">Rechazar</button>
                </div>
              </div>

              <form v-if="approving === r.id" class="mt-3 space-y-3 rounded-lg border border-line bg-surface-2 p-3" @submit.prevent="approve(r)">
                <div class="flex flex-wrap gap-x-5 gap-y-2 text-slate-800">
                  <label class="flex items-center gap-2"><input v-model="form.sheet" type="checkbox" class="h-4 w-4 accent-brand-500" />Acta interna</label>
                  <label class="flex items-center gap-2" :class="r.hasVideo ? '' : 'text-slate-400'" :title="r.hasVideo ? undefined : 'Todavía no hay vídeo de este partido'">
                    <input v-model="form.video" type="checkbox" class="h-4 w-4 accent-brand-500" :disabled="!r.hasVideo" />Vídeo
                  </label>
                  <label class="flex items-center gap-2" :class="form.video ? '' : 'text-slate-400'">
                    <input v-model="form.download" type="checkbox" class="h-4 w-4 accent-brand-500" :disabled="!form.video" />Permitir descargar el vídeo
                  </label>
                </div>
                <div class="flex flex-wrap items-end gap-3">
                  <div class="w-32">
                    <label class="label" :for="`approve-price-${r.id}`">Precio (€)</label>
                    <input :id="`approve-price-${r.id}`" v-model="form.price" type="text" inputmode="decimal" class="input tabular-nums" :class="formInvalid ? 'border-danger' : ''" :disabled="!!freeOnly" @input="form.touched = true" />
                  </div>
                  <button type="submit" class="btn-primary" v-busy="busy === r.id" :disabled="busy === r.id || formInvalid || (!form.sheet && !form.video)">Aprobar y generar el pase</button>
                  <button type="button" class="btn-ghost" @click="approving = null">Cancelar</button>
                </div>
                <p class="text-xs text-slate-500">
                  {{ freeOnly ? 'Gratis: sin la cuenta de cobro del club activa, el pase no puede tener precio.' : '0 = gratis. Lo paga al canjear el código, que verá en su página de pases.' }}
                </p>
              </form>
            </li>
          </ul>
        </section>

        <section class="card mt-6">
          <h2 class="font-semibold text-slate-900">Decididas</h2>
          <p v-if="decided.length === 0" class="mt-1 text-sm text-slate-500">Todavía ninguna.</p>
          <ul v-else class="mt-2 divide-y divide-slate-100">
            <li v-for="r in decided" :key="r.id" class="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
              <div class="min-w-0">
                <p class="text-slate-900">{{ r.requesterName }} · {{ passContents(r.wantsSheet, r.wantsVideo).toLowerCase() }}</p>
                <p class="text-xs text-slate-500">
                  {{ fixture(r.match) }} · {{ r.teamName }}<template v-if="r.decidedAt"> · {{ formatKickoff(r.decidedAt) }}</template>
                  <template v-if="r.passCode"> · pase <code class="font-figures tracking-widest">{{ r.passCode }}</code> {{ r.passRedeemed ? 'canjeado' : 'sin canjear' }}</template>
                </p>
              </div>
              <Badge :tone="passRequestTone[r.status]">{{ passRequestStatusLabels[r.status] }}</Badge>
            </li>
          </ul>
        </section>
      </template>

      <!-- Generados -->
      <section v-else-if="tab === 'generados' && given" class="card">
        <h2 class="sr-only">Pases que habéis dado</h2>
        <p class="mb-3 text-xs text-slate-500">
          Todos los de vuestros equipos: los que da el club, los de las solicitudes que aprobáis y los que genera vuestro cuerpo
          técnico (desde el acta interna o desde sus pases), con quién dio cada uno y si lo han canjeado. Solo se revocan
          los que siguen sin canjear: uno canjeado, aunque fuera gratis, ya es de quien lo canjeó.
        </p>
        <GivenPassesTable :passes="given.passes" club @changed="refreshGiven" />
      </section>

      <!-- Generar un pase -->
      <PassGenerator v-else-if="tab === 'generar'" club />

      <!-- Precios -->
      <template v-else-if="tab === 'precios' && prices">
        <Alert v-if="freeOnly" kind="warning" class="mb-4">{{ freeOnly }}</Alert>
        <section class="card">
          <h2 class="font-semibold text-slate-900">Precios por defecto</h2>
          <p class="mt-1 text-xs text-slate-500">
            Lo que cuesta el acceso a un partido si no le pones uno propio. 0 = gratis. De cada venta, el club se queda el
            {{ prices.clubSharePercent }} % y la plataforma el {{ 100 - prices.clubSharePercent }} % por la gestión.
          </p>
          <form class="mt-3 flex flex-wrap items-end gap-3" @submit.prevent="saveDefaults">
            <div class="w-36">
              <label class="label" for="default-sheet">Acta interna (€)</label>
              <input id="default-sheet" v-model="defaults.sheet" type="text" inputmode="decimal" class="input tabular-nums" :class="charged(defaults.sheet) ? 'border-danger' : ''" />
            </div>
            <div class="w-36">
              <label class="label" for="default-video">Vídeo (€)</label>
              <input id="default-video" v-model="defaults.video" type="text" inputmode="decimal" class="input tabular-nums" :class="charged(defaults.video) ? 'border-danger' : ''" />
            </div>
            <button type="submit" class="btn-primary" v-busy="busy === 'defaults'" :disabled="busy === 'defaults' || defaultsInvalid">Guardar</button>
            <span v-if="saved === 'defaults'" class="text-xs text-success"><Icon icon="check" class="mr-1 h-3 w-3" />Guardado</span>
          </form>
          <p v-if="defaultsBlocked" class="mt-2 text-xs text-danger">Sin la cuenta de cobro activa, el precio tiene que ser 0 (gratis).</p>
        </section>

        <section class="card mt-6">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-semibold text-slate-900">Precio de cada partido</h2>
            <label class="flex items-center gap-2 text-xs text-slate-600">
              <input v-model="onlyWithContent" type="checkbox" class="h-4 w-4 accent-brand-500" />Solo partidos con acta interna o vídeo
            </label>
          </div>
          <p class="mt-1 text-xs text-slate-500">Deja un precio vacío para usar el general.</p>
          <p v-if="matchRows.length === 0" class="mt-3 text-sm text-slate-500">No hay partidos jugados que mostrar.</p>
          <div v-else class="mt-3 overflow-x-auto">
            <table class="min-w-full text-sm">
              <thead class="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <SortHeader class="py-2 pr-3 text-left" label="Partido" title="Fecha del partido" v-bind="matchRowSortState('match')" @sort="sortMatchRows('match')" />
                  <th class="px-2 py-2 text-left">Acta interna (€)</th>
                  <th class="px-2 py-2 text-left">Vídeo (€)</th>
                  <th class="py-2 pl-2" />
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-for="m in sortedMatchRows" :key="rowKey(m)">
                  <td class="py-2 pr-3">
                    <p class="text-slate-900">{{ fixture(m.match) }}</p>
                    <p class="text-xs text-slate-500">
                      {{ m.teamName }} · {{ formatKickoff(m.match.kickoffAt) }}
                      <Badge v-if="!m.openToRequests" tone="slate" class="ml-1">Privada</Badge>
                    </p>
                  </td>
                  <td class="px-2 py-2">
                    <input v-model="rowDrafts[rowKey(m)].sheet" type="text" inputmode="decimal" class="input w-24 tabular-nums" :class="charged(rowDrafts[rowKey(m)].sheet) ? 'border-danger' : ''" :placeholder="centsToEuros(prices.sheetPriceCents)" :disabled="!m.hasSheet" :title="m.hasSheet ? undefined : 'Sin acta interna registrada'" />
                  </td>
                  <td class="px-2 py-2">
                    <input v-model="rowDrafts[rowKey(m)].video" type="text" inputmode="decimal" class="input w-24 tabular-nums" :class="charged(rowDrafts[rowKey(m)].video) ? 'border-danger' : ''" :placeholder="centsToEuros(prices.videoPriceCents)" :disabled="!m.hasVideo" :title="m.hasVideo ? undefined : 'Sin vídeo subido'" />
                  </td>
                  <td class="py-2 pl-2 text-right whitespace-nowrap">
                    <button v-if="rowChanged(m)" type="button" class="btn-secondary btn-sm" v-busy="busy === rowKey(m)" :disabled="busy === rowKey(m) || rowInvalid(m)" :title="rowBlocked(m) ? 'Sin la cuenta de cobro activa, el precio tiene que ser 0 (gratis)' : undefined" @click="saveRow(m)">Guardar</button>
                    <span v-else-if="saved === rowKey(m)" class="text-xs text-success"><Icon icon="check" class="mr-1 h-3 w-3" />Guardado</span>
                    <span v-else-if="freeOnly" class="text-xs text-slate-400" title="Sin la cuenta de cobro activa, los pases son gratis">Gratis</span>
                    <span v-else class="text-xs text-slate-400">{{ passPrice(m.effectiveSheetPriceCents) }} / {{ passPrice(m.effectiveVideoPriceCents) }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>

      <!-- Ventas -->
      <template v-else-if="tab === 'ventas' && earnings">
        <div class="grid gap-3 sm:grid-cols-4">
          <StatCard label="Pases vendidos" :value="earnings.salesCount" />
          <StatCard label="Total cobrado" :value="formatMoney(earnings.grossCents, earnings.currency)" />
          <StatCard :label="`Para el club (${earnings.clubSharePercent} %)`" :value="formatMoney(earnings.clubShareCents, earnings.currency)" />
          <StatCard label="Gestión de la plataforma" :value="formatMoney(earnings.platformShareCents, earnings.currency)" />
        </div>

        <section class="card mt-6">
          <h2 class="font-semibold text-slate-900">Últimas ventas</h2>
          <p v-if="earnings.recent.length === 0" class="mt-1 text-sm text-slate-500">Todavía no habéis vendido ningún pase.</p>
          <div v-else class="mt-2 overflow-x-auto">
            <table class="min-w-full text-sm">
              <thead class="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <SortHeader class="py-2 pr-3 text-left" label="Fecha" title="Fecha de la venta" v-bind="saleSortState('date')" @sort="sortSales('date')" />
                  <SortHeader class="px-2 py-2 text-left" label="Partido" title="Fecha del partido" v-bind="saleSortState('match')" @sort="sortSales('match')" />
                  <SortHeader class="px-2 py-2 text-left" label="Comprador" v-bind="saleSortState('buyer')" @sort="sortSales('buyer')" />
                  <SortHeader class="px-2 py-2 text-right" label="Importe" v-bind="saleSortState('amount')" @sort="sortSales('amount')" />
                  <SortHeader class="px-2 py-2 text-right" label="Club" title="Parte del club" v-bind="saleSortState('club')" @sort="sortSales('club')" />
                  <SortHeader class="py-2 pl-2 pr-1 text-right" label="Plataforma" title="Parte de la plataforma" v-bind="saleSortState('platform')" @sort="sortSales('platform')" />
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-for="sale in sortedSales" :key="sale.id">
                  <td class="py-2 pr-3 whitespace-nowrap text-slate-600">{{ formatKickoff(sale.paidAt) }}</td>
                  <td class="px-2 py-2">
                    <p class="text-slate-900">{{ sale.match ? fixture(sale.match) : 'Partido' }}</p>
                    <p class="text-xs text-slate-500">{{ passContents(sale.includesSheet, sale.includesVideo) }} · {{ sale.teamName }}</p>
                  </td>
                  <td class="px-2 py-2 text-slate-700">{{ sale.buyer ?? '—' }}</td>
                  <td class="px-2 py-2 text-right tabular-nums">{{ formatMoney(sale.amountCents, sale.currency) }}</td>
                  <td class="px-2 py-2 text-right tabular-nums text-success">{{ formatMoney(sale.clubShareCents, sale.currency) }}</td>
                  <td class="py-2 pl-2 pr-1 text-right tabular-nums text-slate-500">{{ formatMoney(sale.platformShareCents, sale.currency) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>

      <!-- Cobros -->
      <ClubPayoutsTab v-else-if="tab === 'cobros' && payouts" :data="payouts" :busy="payoutBusy !== null" @onboard="onboard" />
    </template>
  </div>
</template>
