<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import Spinner from '@/components/ui/Spinner.vue';
import TeamCrest from '@/components/teams/TeamCrest.vue';
import DoorLinkModal from '@/components/attendance/DoorLinkModal.vue';
import TicketTypesModal from '@/components/attendance/TicketTypesModal.vue';
import { fixtureName, hasNoRival, ownKindLabel } from '@/components/attendance/ownMatch';
import { confirmDialog } from '@/composables/useConfirm';
import { useBoxOffice } from '@/composables/useBoxOffice';
import type { BoxOfficeTarget, TicketTypeInput } from '@/types/attendance';
import { formatDayHeading, formatMoney, formatTime } from '@/utils/format';

// La taquilla en directo de un partido, para la puerta: un botón grande por tipo de entrada y otro para quien entra sin
// entrada, cada toque es una persona. Lo mismo para la cuenta del club y para quien tiene el enlace de la puerta; el club,
// además, cambia los tipos y precios, saca el enlace y la vuelve a abrir si se cerró antes de tiempo.
const props = defineProps<{ target: BoxOfficeTarget }>();

const office = useBoxOffice(props.target);
const { box, loading, error, errorCode, actionError, notice, sendError, offline, sending, pending, busy, lastTap, fatal } = office;
const isClub = props.target.kind === 'club';

const money = (cents: number) => formatMoney(cents, box.value?.currency ?? 'EUR');
const number = (value: number) => value.toLocaleString('es-ES');
const people = (n: number) => `${number(n)} ${n === 1 ? 'persona' : 'personas'}`;

const status = computed(() => box.value?.status ?? 'NotOpened');
const match = computed(() => box.value?.match ?? null);
const fixture = computed(() => (match.value ? fixtureName(match.value, box.value?.own) : ''));
const noRival = computed(() => hasNoRival(box.value?.own));
const notPlayable = computed(() => match.value?.status === 'Postponed' || match.value?.status === 'Cancelled');

// Un «+1» que sube y se desvanece en el botón tocado.
const flashes = reactive<Record<string, number>>({});
function tap(ticketId: string | null) {
  office.tap(ticketId);
  const key = ticketId ?? 'free';
  flashes[key] = (flashes[key] ?? 0) + 1;
}

const lastTapName = computed(() => {
  const last = lastTap.value;
  if (!last) return null;
  return last.ticketId === null ? 'Sin entrada' : (box.value?.tickets.find((t) => t.id === last.ticketId)?.name ?? 'Entrada');
});

const sync = computed(() => {
  if (sendError.value) return { tone: 'danger', icon: 'triangle-exclamation', text: `${pending.value} sin mandar: ${sendError.value}` } as const;
  if (offline.value && pending.value) return { tone: 'warning', icon: 'cloud-arrow-up', text: `Sin conexión: ${pending.value} por mandar. Se mandan solas en cuanto vuelva.` } as const;
  if (sending.value || pending.value) return { tone: 'muted', icon: 'cloud-arrow-up', text: pending.value ? `Guardando ${pending.value}…` : 'Guardando…' } as const;
  return { tone: 'success', icon: 'circle-check', text: 'Todo guardado' } as const;
});
const syncClass = computed(() => ({ danger: 'text-danger', warning: 'text-warning', muted: 'text-slate-500', success: 'text-success' })[sync.value.tone]);

async function start() {
  const current = box.value;
  if (!current) return;
  // La cuenta del club sin tipos preparados los elige al empezar; con ellos, empieza con esos (se cambian luego).
  if (isClub && current.tickets.length === 0) return void (ticketsOpen.value = true);
  await office.open();
}

async function closeBoxOffice() {
  const current = box.value;
  if (!current) return;
  const ok = await confirmDialog({
    title: 'Cerrar la taquilla',
    message: `Se cierra también para las otras puertas y el partido queda apuntado con ${people(current.people)} y ${money(current.revenueCents)}.${
      pending.value ? ` Antes se mandan los ${pending.value} toques que faltan.` : ''
    }${isClub ? ' Si hace falta, se puede volver a abrir hoy mismo.' : ' Volver a abrirla es cosa del club.'}`,
    confirmLabel: 'Cerrar la taquilla',
  });
  if (ok) await office.close();
}

// --- Solo la cuenta del club: tipos y precios, y el enlace de la puerta ---
const ticketsOpen = ref(false);
const ticketsInitial = computed(() => (box.value?.tickets ?? []).map((t) => ({ id: t.id, name: t.name, priceCents: t.priceCents })));
const lockedIds = computed(() => (box.value?.tickets ?? []).filter((t) => t.count > 0).map((t) => t.id));
async function saveTickets(tickets: TicketTypeInput[]) {
  const ok = status.value === 'NotOpened' && box.value?.canOpen ? await office.open(tickets) : await office.setTickets(tickets);
  if (ok) ticketsOpen.value = false;
}

const doorOpen = ref(false);

function prepareFromDoor() {
  doorOpen.value = false;
  ticketsOpen.value = true;
}

function dismissNotice() {
  notice.value = null;
}
</script>

<template>
  <div>
    <Spinner v-if="loading && !box" />

    <div v-else-if="!box" class="card space-y-3">
      <Alert kind="error">{{ error ?? 'No hemos podido cargar la taquilla.' }}</Alert>
      <RouterLink v-if="isClub && errorCode === 'attendance.license_required'" :to="{ name: 'licenses' }" class="btn-secondary">Renovar la licencia del club</RouterLink>
      <button v-else-if="!fatal" type="button" class="btn-secondary" @click="office.reload()">
        <Icon icon="rotate-right" class="h-3.5 w-3.5" />Volver a intentarlo
      </button>
    </div>

    <div v-else class="space-y-4">
      <!-- El partido (abierta, va dentro de la tarjeta de lo contado, para que en el móvil los botones quepan sin bajar) -->
      <section v-if="status !== 'Open'" class="card">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div class="flex shrink-0 items-center -space-x-1.5" aria-hidden="true">
            <TeamCrest :src="box.match.homeTeam.crestUrl" :name="box.match.homeTeam.name" :short-name="box.match.homeTeam.shortName" size="sm" />
            <TeamCrest v-if="!noRival" :src="box.match.awayTeam.crestUrl" :name="box.match.awayTeam.name" :short-name="box.match.awayTeam.shortName" size="sm" />
          </div>
          <div class="min-w-0 flex-1 basis-40">
            <p class="break-words font-semibold text-slate-900">{{ fixture }}</p>
            <p class="text-xs text-slate-500">{{ formatDayHeading(box.match.kickoffAt) }} · {{ formatTime(box.match.kickoffAt) }} · {{ box.teamName }}<template v-if="box.own"> · {{ ownKindLabel(box.own.kind) }}</template></p>
          </div>
          <Badge v-if="status === 'Closed'" tone="slate"><Icon icon="lock" class="mr-1 h-2.5 w-2.5" />Cerrada</Badge>
          <Badge v-else tone="slate">Sin abrir</Badge>
        </div>
      </section>

      <Alert v-if="error" kind="error">{{ error }}</Alert>
      <Alert v-if="actionError" kind="error">{{ actionError }}</Alert>
      <Alert v-if="notice" kind="warning">
        {{ notice }}
        <button type="button" class="mt-1 block text-xs font-medium underline" @click="dismissNotice">Entendido</button>
      </Alert>

      <!-- Sin abrir: iniciar la recaudación (el día del partido) -->
      <section v-if="status === 'NotOpened'" class="card space-y-4">
        <template v-if="box.canOpen">
          <div>
            <h2 class="font-semibold text-slate-900">Iniciar la recaudación</h2>
            <p class="mt-1 text-sm text-slate-600">
              Al iniciarla, cada toque en un botón es una persona que entra. Puedes empezar antes del saque: la gente entra antes.
            </p>
          </div>
          <div v-if="box.tickets.length" class="rounded-lg border border-line p-3">
            <p class="text-xs font-medium uppercase tracking-wide text-slate-500">Entradas</p>
            <ul class="mt-1 space-y-0.5 text-sm">
              <li v-for="t in box.tickets" :key="t.id" class="flex justify-between gap-3">
                <span class="min-w-0 break-words text-slate-800">{{ t.name }}</span><span class="shrink-0 tabular-nums text-slate-600">{{ money(t.priceCents) }}</span>
              </li>
              <li class="flex justify-between gap-3"><span class="text-slate-800">Sin entrada</span><span class="shrink-0 text-slate-500">gratis</span></li>
            </ul>
            <button v-if="isClub" type="button" class="btn-ghost btn-sm mt-2" @click="ticketsOpen = true"><Icon icon="pen" class="h-3 w-3" />Cambiar entradas y precios</button>
          </div>
          <Alert v-else-if="!isClub" kind="warning">
            El club no ha preparado los tipos de entrada: solo se pueden contar las personas sin entrada. Si se cobra entrada,
            pídele que los prepare.
          </Alert>
          <button type="button" class="btn-primary w-full py-4 text-base" v-busy="busy" :disabled="busy" @click="start">
            <Icon icon="play" class="h-4 w-4" />Iniciar la recaudación
          </button>
        </template>
        <template v-else>
          <h2 class="font-semibold text-slate-900">La taquilla todavía no está abierta</h2>
          <p class="text-sm text-slate-600">
            <template v-if="notPlayable">El partido está {{ box.match.status === 'Cancelled' ? 'cancelado' : 'aplazado' }}: no se abre la taquilla.</template>
            <template v-else>Se abre el día del partido, {{ formatDayHeading(box.match.kickoffAt).toLowerCase() }}. Vuelve a esta página ese día.</template>
          </p>
          <button v-if="isClub && !notPlayable" type="button" class="btn-secondary" @click="ticketsOpen = true"><Icon icon="ticket" class="h-3.5 w-3.5" />Preparar las entradas</button>
        </template>
      </section>

      <!-- Abierta: los botones de la puerta -->
      <template v-else-if="status === 'Open'">
        <section class="card">
          <div class="flex items-center gap-2">
            <div class="flex shrink-0 items-center -space-x-1" aria-hidden="true">
              <TeamCrest :src="box.match.homeTeam.crestUrl" :name="box.match.homeTeam.name" :short-name="box.match.homeTeam.shortName" size="xs" />
              <TeamCrest v-if="!noRival" :src="box.match.awayTeam.crestUrl" :name="box.match.awayTeam.name" :short-name="box.match.awayTeam.shortName" size="xs" />
            </div>
            <p class="min-w-0 flex-1 break-words text-sm font-semibold leading-tight text-slate-900">{{ fixture }}</p>
            <Badge tone="green" class="shrink-0">
              <span class="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-success" aria-hidden="true" />Abierta
            </Badge>
          </div>
          <p class="mt-1 text-xs text-slate-500">
            {{ formatDayHeading(box.match.kickoffAt) }} · {{ formatTime(box.match.kickoffAt) }}<template v-if="box.otherDevices > 0">
              · <span class="font-medium text-info">{{ box.otherDevices === 1 ? 'otra puerta apuntando' : `${box.otherDevices} puertas más apuntando` }}</span></template>
          </p>
          <div class="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3" aria-live="polite">
            <div>
              <p class="text-xs font-medium uppercase tracking-wide text-slate-500">Personas</p>
              <p class="font-figures text-4xl font-extrabold tabular-nums text-slate-900 sm:text-5xl">{{ number(box.people) }}</p>
            </div>
            <div class="text-right">
              <p class="text-xs font-medium uppercase tracking-wide text-slate-500">Recaudado</p>
              <p class="break-words font-figures text-2xl font-extrabold tabular-nums text-slate-900 sm:text-4xl">{{ money(box.revenueCents) }}</p>
            </div>
          </div>
          <p v-if="box.otherDevices > 0 || box.peopleMine !== box.people" class="mt-2 text-xs text-slate-500">
            Desde este móvil: {{ people(box.peopleMine) }} · {{ money(box.revenueMineCents) }}
          </p>
        </section>

        <div class="@container">
          <!-- Siempre a dos columnas (tres en pantallas anchas): en un móvil de 280 px caben todos sin bajar. En los muy
               estrechos el «+1» se esconde para que la cifra quepa: el botón es la tarjeta entera. -->
          <div class="grid grid-cols-2 gap-2 @[17rem]:gap-3 @3xl:grid-cols-3">
            <button
              v-for="t in box.tickets"
              :key="t.id"
              type="button"
              class="relative flex min-h-28 min-w-0 flex-col justify-between overflow-hidden rounded-2xl border-2 border-line bg-surface p-3 text-left shadow-card transition duration-100 select-none hover:border-brand-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 active:scale-[0.97] active:border-action sm:p-4"
              :aria-label="`Entra una persona con entrada ${t.name} (${money(t.priceCents)}). Lleva ${number(t.count)}.`"
              @click="tap(t.id)"
            >
              <span class="min-w-0">
                <span class="block break-words font-semibold leading-tight text-slate-900">{{ t.name }}</span>
                <span class="mt-0.5 block text-xs tabular-nums text-slate-500">{{ money(t.priceCents) }}</span>
              </span>
              <span class="mt-3 flex flex-wrap items-end justify-between gap-x-2 gap-y-1">
                <span class="font-figures text-3xl font-extrabold leading-none tabular-nums text-slate-900 @[17rem]:text-4xl">{{ number(t.count) }}</span>
                <span class="hidden shrink-0 items-center gap-1 rounded-full bg-action px-2.5 py-1 text-xs font-bold text-white @[17rem]:inline-flex"><Icon icon="plus" class="h-2.5 w-2.5" />1</span>
              </span>
              <span v-if="flashes[t.id]" :key="flashes[t.id]" class="box-office-plus pointer-events-none absolute right-4 top-9 font-figures text-xl font-extrabold text-success" aria-hidden="true">+1</span>
            </button>

            <button
              type="button"
              class="relative flex min-h-28 min-w-0 flex-col justify-between overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-surface-2 p-3 text-left transition duration-100 select-none hover:border-brand-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 active:scale-[0.97] active:border-action sm:p-4"
              :aria-label="`Entra una persona sin entrada. Lleva ${number(box.freeEntries)}.`"
              @click="tap(null)"
            >
              <span class="min-w-0">
                <span class="block font-semibold leading-tight text-slate-900">Sin entrada</span>
                <span class="mt-0.5 block text-xs text-slate-500">Socios, invitados...</span>
              </span>
              <span class="mt-3 flex flex-wrap items-end justify-between gap-x-2 gap-y-1">
                <span class="font-figures text-3xl font-extrabold leading-none tabular-nums text-slate-900 @[17rem]:text-4xl">{{ number(box.freeEntries) }}</span>
                <span class="hidden shrink-0 items-center gap-1 rounded-full bg-slate-700 px-2.5 py-1 text-xs font-bold text-surface @[17rem]:inline-flex"><Icon icon="plus" class="h-2.5 w-2.5" />1</span>
              </span>
              <span v-if="flashes.free" :key="flashes.free" class="box-office-plus pointer-events-none absolute right-4 top-9 font-figures text-xl font-extrabold text-success" aria-hidden="true">+1</span>
            </button>
          </div>
        </div>

        <!-- Siempre a mano: deshacer el último toque y si está todo guardado -->
        <div class="sticky bottom-0 z-10 rounded-t-xl border border-line bg-surface/95 px-3 pb-3 pt-2 shadow-card backdrop-blur">
          <p class="flex items-start gap-1.5 text-xs" :class="syncClass" role="status">
            <Icon :icon="sync.icon" class="mt-0.5 h-3 w-3 shrink-0" :class="{ 'animate-pulse': sending }" />
            <span class="min-w-0 break-words">{{ sync.text }}</span>
          </p>
          <button type="button" class="btn-secondary mt-2 w-full" :disabled="!lastTap" @click="office.undo()">
            <Icon icon="arrow-rotate-left" class="h-3.5 w-3.5" />
            <span class="min-w-0 truncate">{{ lastTapName ? `Deshacer: ${lastTapName}` : 'Deshacer' }}</span>
          </button>
        </div>

        <section class="card space-y-3">
          <div v-if="isClub" class="flex flex-wrap gap-2">
            <button type="button" class="btn-ghost btn-sm" @click="ticketsOpen = true"><Icon icon="ticket" class="h-3 w-3" />Entradas y precios</button>
            <button type="button" class="btn-ghost btn-sm" @click="doorOpen = true"><Icon icon="link" class="h-3 w-3" />Enlace para la puerta</button>
          </div>
          <button type="button" class="btn-secondary w-full" v-busy="busy" :disabled="busy" @click="closeBoxOffice">
            <Icon icon="lock" class="h-3.5 w-3.5" />Cerrar la taquilla
          </button>
          <p class="text-xs text-slate-500">
            Al cerrarla, el partido queda apuntado con lo contado.{{ isClub ? ' Después se puede corregir a mano (por ejemplo, al contar las entradas en papel).' : '' }}
          </p>
        </section>
      </template>

      <!-- Cerrada: lo que se contó -->
      <section v-else class="card space-y-4">
        <div>
          <h2 class="font-semibold text-slate-900">Taquilla cerrada</h2>
          <p v-if="box.closedAt" class="text-xs text-slate-500">A las {{ formatTime(box.closedAt) }}. El partido queda apuntado con lo contado.</p>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <p class="text-xs font-medium uppercase tracking-wide text-slate-500">Personas</p>
            <p class="font-figures text-3xl font-extrabold tabular-nums text-slate-900">{{ number(box.people) }}</p>
          </div>
          <div class="text-right">
            <p class="text-xs font-medium uppercase tracking-wide text-slate-500">Recaudado</p>
            <p class="break-words font-figures text-2xl font-extrabold tabular-nums text-slate-900">{{ money(box.revenueCents) }}</p>
          </div>
        </div>
        <ul class="divide-y divide-slate-100 text-sm">
          <li v-for="t in box.tickets" :key="t.id" class="flex flex-wrap justify-between gap-x-3 py-1.5">
            <span class="min-w-0 break-words text-slate-800">{{ t.name }}</span>
            <span class="tabular-nums text-slate-600">{{ number(t.count) }} × {{ money(t.priceCents) }} = <span class="font-semibold text-slate-900">{{ money(t.amountCents) }}</span></span>
          </li>
          <li class="flex flex-wrap justify-between gap-x-3 py-1.5">
            <span class="text-slate-800">Sin entrada</span><span class="tabular-nums font-semibold text-slate-900">{{ number(box.freeEntries) }}</span>
          </li>
        </ul>
        <p v-if="box.peopleMine > 0 && box.peopleMine !== box.people" class="text-xs text-slate-500">
          Desde este móvil: {{ people(box.peopleMine) }} · {{ money(box.revenueMineCents) }} (para cuadrar la caja de esta puerta).
        </p>
        <p v-if="pending" class="flex items-start gap-1.5 text-xs" :class="syncClass"><Icon :icon="sync.icon" class="mt-0.5 h-3 w-3 shrink-0" />{{ sync.text }}</p>
        <div v-if="isClub" class="flex flex-wrap gap-2">
          <button v-if="box.canOpen" type="button" class="btn-secondary" v-busy="busy" :disabled="busy" @click="office.open()">
            <Icon icon="play" class="h-3.5 w-3.5" />Volver a abrir
          </button>
          <RouterLink :to="{ name: 'club-attendance', query: { partido: box.matchId, corregir: '1' } }" class="btn-ghost">
            <Icon icon="pen" class="h-3.5 w-3.5" />Corregir a mano
          </RouterLink>
        </div>
        <p v-else class="text-sm text-slate-600">Si hay que corregir algo (por ejemplo, al contar las entradas en papel), avisa al club.</p>
      </section>
    </div>

    <TicketTypesModal
      v-if="isClub && box"
      :open="ticketsOpen"
      :title="status === 'NotOpened' && box.canOpen ? 'Iniciar la recaudación' : 'Entradas y precios'"
      :confirm-label="status === 'NotOpened' && box.canOpen ? 'Iniciar la recaudación' : 'Guardar'"
      :intro="status === 'Open' ? 'Los cambios llegan a todas las puertas en unos segundos. Un tipo con personas apuntadas no se puede quitar.' : 'Los tipos de entrada que se venden en la puerta y su precio.'"
      :initial="ticketsInitial"
      :locked-ids="lockedIds"
      :currency="box.currency"
      :busy="busy"
      :error="actionError"
      @close="ticketsOpen = false"
      @confirm="saveTickets"
    />
    <DoorLinkModal
      v-if="isClub && box"
      :open="doorOpen"
      :fixture="fixture"
      :door-token="box.doorToken"
      :last-day="box.doorLinkLastDay"
      :has-ticket-types="box.tickets.length > 0"
      :busy="busy"
      :error="actionError"
      @close="doorOpen = false"
      @create="office.createDoorLink()"
      @remove="office.removeDoorLink()"
      @prepare="prepareFromDoor"
    />
  </div>
</template>

<style scoped>
@keyframes box-office-plus {
  from {
    opacity: 1;
    transform: translateY(0);
  }
  to {
    opacity: 0;
    transform: translateY(-1.75rem);
  }
}
.box-office-plus {
  animation: box-office-plus 650ms ease-out forwards;
}
@media (prefers-reduced-motion: reduce) {
  .box-office-plus {
    animation: none;
    opacity: 0;
  }
}
</style>
