<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import PassRecipientPicker from '@/components/passes/PassRecipientPicker.vue';
import { useSmoothSwap } from '@/composables/useSmoothSwap';
import { useAuthStore } from '@/stores/auth';
import type { MatchPassDto, MatchPassesDto, PassRecipientDto } from '@/types/api';
import { formatKickoff, passContents, passPrice, passStatusLabels } from '@/utils/format';
import { centsToEuros, confirmRevoke, eurosToCents, passLink, passStatusTone, revocable, useCopy } from '@/components/passes/passes';

const props = defineProps<{
  squadId: string;
  matchId: string;
  /** Se llega desde el vídeo recién subido (o desde el acta interna): el formulario viene marcado y a la vista. */
  preset?: 'video' | 'sheet' | null;
  /** Desde «Generar un pase» se dice de qué partido es (en el acta interna ya se sabe). */
  title?: string;
}>();
// Se ha generado o revocado un pase: quien muestra la lista de los dados la vuelve a leer.
const emit = defineEmits<{ changed: [] }>();

// Los precios y la cuenta de cobro son del club: solo él tiene «Pases del club»; el cuerpo técnico lo lee.
const auth = useAuthStore();

const data = shallowRef<MatchPassesDto | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);

// Desde «Generar un pase» el panel no se vuelve a montar al cambiar de partido: lo anterior se queda atenuado (y sin
// poder tocarse) hasta que llega lo nuevo, que entra con la altura animada; el título cambia a la vez que el contenido.
// Si se cambia otra vez antes de que llegue, solo cuenta la última respuesta.
const key = computed(() => `${props.squadId}:${props.matchId}`);
const loadedFor = ref<string | null>(null);
const stale = computed(() => !!data.value && loadedFor.value !== key.value);
const heading = ref(props.title);
const box = ref<HTMLElement | null>(null);
const content = ref<HTMLElement | null>(null);
const { swap } = useSmoothSwap(box, content);
let latest = 0;

async function load() {
  const request = ++latest;
  const wanted = key.value;
  loading.value = true;
  error.value = null;
  try {
    const passes = await api.passes.forMatch(props.squadId, props.matchId);
    if (request !== latest) return;
    await swap(() => {
      if (loadedFor.value !== wanted) resetForm();
      data.value = passes;
      loadedFor.value = wanted;
      heading.value = props.title;
      loading.value = false;
    });
  } catch (e) {
    if (request !== latest) return;
    // Nunca el formulario de un partido con los datos de otro: si falla el nuevo, solo el aviso.
    if (loadedFor.value !== wanted) {
      data.value = null;
      loadedFor.value = null;
      heading.value = props.title;
    }
    error.value = errorMessage(e);
  } finally {
    if (request === latest) loading.value = false;
  }
}

watch(key, () => void load(), { immediate: true });

// --- Nuevo pase ---
const includesSheet = ref(true);
const includesVideo = ref(false);
const allowsDownload = ref(false);
const recipient = ref('');
// La cuenta a la que se manda (opcional): solo ella podrá canjearlo. Al cambiar de partido se elige de nuevo.
const sendTo = ref<PassRecipientDto | null>(null);
const price = ref('');
const priceTouched = ref(false);
const busy = ref(false);
const created = ref<MatchPassDto | null>(null);
const { copied, copy } = useCopy();

// Otro partido, el formulario de cero (como si se abriera por primera vez).
function resetForm() {
  includesSheet.value = true;
  includesVideo.value = false;
  allowsDownload.value = false;
  recipient.value = '';
  sendTo.value = null;
  priceTouched.value = false;
  created.value = null;
}

// Sin la cuenta de cobro del club activa, los pases solo pueden ser gratis.
const canCharge = computed(() => data.value?.canCharge ?? true);

// Precio por defecto: el del club para este partido según lo que incluya; se puede cambiar para este pase.
const suggested = computed(() =>
  data.value && canCharge.value ? (includesSheet.value ? data.value.sheetPriceCents : 0) + (includesVideo.value ? data.value.videoPriceCents : 0) : 0,
);
watch(suggested, (cents) => { if (!priceTouched.value || !canCharge.value) price.value = centsToEuros(cents); }, { immediate: true });
watch(includesVideo, (video) => { if (!video) allowsDownload.value = false; });

const priceCents = computed(() => eurosToCents(price.value));
const priceInvalid = computed(() => priceCents.value === null || (!canCharge.value && priceCents.value > 0));

// Con preset, el formulario se marca según de dónde se viene y se lleva a la vista.
const formRef = ref<HTMLFormElement | null>(null);
const presetNote = ref<'video' | 'sheet' | null>(null);
watch(
  () => [data.value, props.preset] as const,
  async ([loaded, preset]) => {
    if (!loaded || !preset) return;
    if (preset === 'video') {
      includesVideo.value = loaded.hasVideo;
      includesSheet.value = loaded.hasSheet;
      allowsDownload.value = false;
    } else {
      includesSheet.value = true;
      includesVideo.value = false;
      allowsDownload.value = false;
    }
    priceTouched.value = false;
    presetNote.value = preset;
    await nextTick();
    formRef.value?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  },
  { immediate: true },
);

async function create() {
  if (stale.value || (!includesSheet.value && !includesVideo.value)) return;
  if (priceCents.value === null) return;
  const wanted = key.value;
  busy.value = true;
  error.value = null;
  try {
    const pass = await api.passes.create(props.squadId, props.matchId, {
      includesSheet: includesSheet.value,
      includesVideo: includesVideo.value,
      allowsDownload: allowsDownload.value,
      priceCents: priceCents.value,
      recipient: recipient.value.trim() || null,
      sendTo: sendTo.value ? { kind: sendTo.value.kind, id: sendTo.value.id } : null,
    });
    emit('changed');
    // Si mientras tanto se eligió otro partido, el pase está dado, pero lo que se ve ya es del otro.
    if (key.value !== wanted) return;
    await swap(() => {
      created.value = pass;
      recipient.value = '';
      sendTo.value = null;
      priceTouched.value = false;
      price.value = centsToEuros(suggested.value);
    });
    await load();
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}

async function revoke(pass: MatchPassDto) {
  if (stale.value || !(await confirmRevoke(pass))) return;
  const wanted = key.value;
  busy.value = true;
  error.value = null;
  try {
    const passes = await api.passes.revoke(props.squadId, props.matchId, pass.id);
    emit('changed');
    if (key.value !== wanted) return;
    await swap(() => {
      data.value = passes;
      if (created.value?.id === pass.id) created.value = null;
    });
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section ref="box" class="card" :aria-busy="loading">
    <h2 class="font-semibold text-slate-900">{{ heading ? `Pases de ${heading}` : 'Pases de este partido' }}</h2>
    <p class="mt-1 text-xs text-slate-500">
      Lo interno (acta interna y vídeo) solo lo ve tu plantilla. Para que lo vea alguien de fuera, genera un pase: es un
      código de un solo uso que se canjea dentro de Tercer Tiempo y queda ligado a la cuenta que lo canjea. Si tiene precio,
      lo paga al canjearlo. También puedes mandárselo a una cuenta de la app: solo ella podrá canjearlo. Mientras nadie lo
      canjee, lo puedes revocar; una vez canjeado, aunque sea gratis, ya no.
    </p>

    <Alert v-if="error" kind="error" class="mt-3">{{ error }}</Alert>

    <!-- Primera carga: la forma de lo que viene (precios, formulario y generados), así no salta al llegar. -->
    <div v-if="loading && !data" class="mt-3" role="status" aria-label="Cargando los pases del partido…">
      <span class="skeleton block h-3 w-11/12" />
      <span class="skeleton mt-1.5 block h-3 w-3/5" />
      <div class="mt-4 space-y-3 rounded-lg border border-line bg-surface-2 p-3">
        <div class="flex flex-wrap gap-x-5 gap-y-2">
          <span class="skeleton h-4 w-28" />
          <span class="skeleton h-4 w-16" />
          <span class="skeleton h-4 w-44" />
        </div>
        <div>
          <span class="skeleton block h-3.5 w-48" />
          <span class="skeleton mt-1.5 block h-10" />
        </div>
        <div class="flex flex-wrap items-end gap-3">
          <span class="skeleton h-10 w-32" />
          <span class="skeleton h-10 min-w-48 flex-1" />
          <span class="skeleton h-10 w-36" />
        </div>
      </div>
      <span class="skeleton mt-5 block h-4 w-24" />
      <span class="skeleton mt-2 block h-9" />
      <span class="sr-only">Cargando los pases del partido…</span>
    </div>

    <!-- Al cambiar de partido, lo anterior se queda atenuado y sin poder tocarse hasta que llega lo nuevo. -->
    <div v-else-if="data" ref="content" class="transition-opacity duration-200" :class="{ 'is-refreshing': stale }" :inert="stale || undefined">
      <p class="mt-3 text-xs text-slate-500">
        <template v-if="data.canCharge">
          Precios de este partido: acta interna {{ passPrice(data.sheetPriceCents, data.currency) }} · vídeo {{ passPrice(data.videoPriceCents, data.currency) }}.
          <template v-if="auth.isClub">Se cambian en <RouterLink :to="{ path: '/club/pases', query: { tab: 'precios' } }" class="text-accent-400 hover:underline">Pases del club</RouterLink>.</template>
          <template v-else>Los pone el club; puedes cambiar el de cada pase al generarlo.</template>
        </template>
        <template v-else>
          Por ahora, los pases solo pueden ser gratis: el club no tiene activa su cuenta de cobro.
          <template v-if="auth.isClub">Se da de alta en <RouterLink :to="{ path: '/club/pases', query: { tab: 'cobros' } }" class="text-accent-400 hover:underline">Pases del club</RouterLink>.</template>
          <template v-else>La da de alta el club, en sus pases.</template>
        </template>
        <template v-if="data.openToRequests"> La plantilla está abierta a solicitudes: las que lleguen las aprueba el club.</template>
        <template v-else> La plantilla es privada: nadie puede pedir acceso, solo lo tendrá quien reciba un pase.</template>
      </p>

      <p v-if="presetNote === 'video'" class="mt-4 text-sm font-medium text-slate-900">
        <Icon icon="video" class="mr-1.5 h-3.5 w-3.5 text-accent-400" />Pase del vídeo que has subido: marca qué incluye, pon el precio y genera el código.
      </p>
      <p v-else-if="presetNote === 'sheet'" class="mt-4 text-sm font-medium text-slate-900">
        <Icon icon="clipboard-list" class="mr-1.5 h-3.5 w-3.5 text-accent-400" />Pase del acta interna: marca qué incluye, pon el precio y genera el código.
      </p>

      <form ref="formRef" class="mt-4 space-y-3 rounded-lg border bg-surface-2 p-3 transition" :class="presetNote ? 'border-brand-400 ring-2 ring-brand-400/40' : 'border-line'" @submit.prevent="create">
        <div class="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-800">
          <label class="flex items-center gap-2" :class="data.hasSheet ? '' : 'text-slate-400'" :title="data.hasSheet ? undefined : 'Todavía no hay acta interna registrada'">
            <input v-model="includesSheet" type="checkbox" class="h-4 w-4 accent-brand-500" />Acta interna
          </label>
          <label class="flex items-center gap-2" :class="data.hasVideo ? '' : 'text-slate-400'" :title="data.hasVideo ? undefined : 'Sube antes el vídeo del partido'">
            <input v-model="includesVideo" type="checkbox" class="h-4 w-4 accent-brand-500" :disabled="!data.hasVideo" />Vídeo
          </label>
          <label class="flex items-center gap-2" :class="includesVideo ? '' : 'text-slate-400'">
            <input v-model="allowsDownload" type="checkbox" class="h-4 w-4 accent-brand-500" :disabled="!includesVideo" />Permitir descargar el vídeo
          </label>
        </div>
        <div>
          <label class="label" for="pass-send-to">Mandarlo a una cuenta (opcional)</label>
          <PassRecipientPicker id="pass-send-to" v-model="sendTo" :squad-id="squadId" :disabled="busy" />
          <p class="mt-1 text-xs text-slate-500">
            <template v-if="sendTo">Solo esa cuenta podrá canjearlo: le llegará un aviso y lo tendrá en «Mis pases», en «Por canjear».</template>
            <template v-else>
              Búscala por su nombre: salen los clubes y los técnicos con perfil, los jugadores de tus plantillas y quien ya ha
              tratado contigo por los pases. Si no eliges ninguna, el código vale para quien lo canjee primero.
            </template>
          </p>
        </div>
        <div class="flex flex-wrap items-end gap-3">
          <div class="w-32">
            <label class="label" for="pass-price">Precio (€)</label>
            <input
              id="pass-price"
              v-model="price"
              type="text"
              inputmode="decimal"
              class="input tabular-nums"
              :class="priceInvalid ? 'border-danger' : ''"
              :disabled="!canCharge"
              :title="canCharge ? undefined : 'Sin la cuenta de cobro del club activa, el pase solo puede ser gratis'"
              @input="priceTouched = true"
            />
          </div>
          <div class="min-w-48 flex-1">
            <label class="label" for="pass-recipient">Para quién (nota tuya, opcional)</label>
            <input id="pass-recipient" v-model="recipient" type="text" maxlength="100" class="input" placeholder="Ej.: analista del rival, ojeador…" />
          </div>
          <button type="submit" class="btn-primary" v-busy="busy" :disabled="busy || priceInvalid || (!includesSheet && !includesVideo)">
            <Icon :icon="sendTo ? 'paper-plane' : 'ticket'" class="mr-1.5 h-3.5 w-3.5" />{{ sendTo ? 'Generar y mandar' : 'Generar pase' }}
          </button>
        </div>
        <p v-if="data.canCharge" class="text-xs text-slate-500">0 = gratis. De lo que se cobre, tu club se queda el {{ data.clubSharePercent }} % y la plataforma el {{ 100 - data.clubSharePercent }} %.</p>
        <p v-else class="text-xs text-slate-500">Gratis: sin la cuenta de cobro del club activa, el pase no puede tener precio.</p>
      </form>

      <div v-if="created" class="mt-4 rounded-lg border border-success-line bg-success-soft p-3 text-sm text-success-strong">
        <p class="font-semibold">Pase listo: {{ passContents(created.includesSheet, created.includesVideo, created.allowsDownload) }} · {{ passPrice(created.priceCents, created.currency) }}</p>
        <div class="mt-2 flex flex-wrap items-center gap-2">
          <code class="rounded bg-surface px-2 py-1 font-figures text-base tracking-widest text-slate-900">{{ created.code }}</code>
          <button type="button" class="btn-secondary btn-sm" @click="copy(created.code, 'code')"><Icon icon="copy" class="mr-1.5 h-3 w-3" />{{ copied === 'code' ? 'Copiado ✓' : 'Copiar código' }}</button>
          <button type="button" class="btn-secondary btn-sm" @click="copy(passLink(created.code), 'link')"><Icon icon="link" class="mr-1.5 h-3 w-3" />{{ copied === 'link' ? 'Copiado ✓' : 'Copiar enlace' }}</button>
        </div>
        <p v-if="created.forAccount" class="mt-1 text-xs">
          Mandado a {{ created.forAccount }}: le ha llegado un aviso y lo tiene en «Mis pases». Solo esa cuenta puede canjearlo,
          antes del {{ formatKickoff(created.expiresAt) }}.
        </p>
        <p v-else class="mt-1 text-xs">Envíaselo a quien quieras. Se canjea una sola vez, con su cuenta, antes del {{ formatKickoff(created.expiresAt) }}.</p>
      </div>

      <h3 class="mt-5 text-sm font-semibold text-slate-900">Generados</h3>
      <p v-if="data.passes.length === 0" class="mt-1 text-sm text-slate-500">Todavía no has dado ningún pase de este partido.</p>
      <ul v-else class="mt-2 divide-y divide-slate-100">
        <li v-for="pass in data.passes" :key="pass.id" class="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
          <div class="min-w-0">
            <p class="text-slate-900">
              <code class="mr-2 font-figures tracking-widest">{{ pass.code }}</code>
              <Badge :tone="passStatusTone[pass.status]">{{ passStatusLabels[pass.status] }}</Badge>
              <Badge v-if="pass.fromRequest" tone="slate" class="ml-1">Solicitud</Badge>
              <Badge v-else-if="pass.forAccount" tone="blue" class="ml-1">Mandado</Badge>
            </p>
            <p class="text-xs text-slate-500">
              {{ passContents(pass.includesSheet, pass.includesVideo, pass.allowsDownload) }} · {{ passPrice(pass.priceCents, pass.currency) }}
              <template v-if="pass.forAccount && !pass.fromRequest"> · mandado a {{ pass.forAccount }}</template>
              <template v-if="pass.recipient"> · para {{ pass.recipient }}</template>
              <template v-if="pass.redeemedBy && pass.redeemedAt"> · canjeado por {{ pass.redeemedBy }} el {{ formatKickoff(pass.redeemedAt) }}</template>
              <template v-else-if="pass.status === 'Pending'"> · canjeable hasta el {{ formatKickoff(pass.expiresAt) }}</template>
            </p>
          </div>
          <div class="flex gap-2">
            <button v-if="pass.status === 'Pending'" type="button" class="btn-ghost btn-sm" @click="copy(passLink(pass.code), pass.id)">
              <Icon icon="link" class="mr-1.5 h-3 w-3" />{{ copied === pass.id ? 'Copiado ✓' : 'Enlace' }}
            </button>
            <button v-if="revocable(pass)" type="button" class="btn-ghost-danger btn-sm" :disabled="busy" @click="revoke(pass)">Revocar</button>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>
