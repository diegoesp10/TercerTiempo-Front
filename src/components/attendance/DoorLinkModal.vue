<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Alert from '@/components/ui/Alert.vue';
import Modal from '@/components/ui/Modal.vue';
import { confirmDialog } from '@/composables/useConfirm';

// El enlace de la puerta: lo saca la cuenta del club para quien vaya a cobrar, que lo abre en su móvil sin cuenta y solo ve
// la taquilla de ese partido. Vale hasta el día siguiente al del partido; uno nuevo deja sin valor el anterior.
const props = withDefaults(
  defineProps<{
    open: boolean;
    fixture: string;
    doorToken: string | null;
    /** Último día en que vale (aaaa-mm-dd). */
    lastDay: string | null;
    /** Sin tipos de entrada preparados, desde la puerta solo se cuentan las personas sin entrada. */
    hasTicketTypes: boolean;
    busy?: boolean;
    error?: string | null;
  }>(),
  { busy: false, error: null },
);
const emit = defineEmits<{ close: []; create: []; remove: []; prepare: [] }>();

const url = computed(() => (props.doorToken ? `${window.location.origin}/taquilla/${props.doorToken}` : null));
const lastDayText = computed(() => {
  if (!props.lastDay) return null;
  const [y, m, d] = props.lastDay.split('-').map(Number);
  return new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(y, m - 1, d));
});

// El QR, negro sobre blanco en los dos temas (la cámara no lee bien uno invertido); la librería solo se baja aquí.
const qr = ref<string | null>(null);
watch(
  [url, () => props.open],
  async ([value, open]) => {
    qr.value = null;
    if (!value || !open) return;
    const { toDataURL } = await import('qrcode');
    if (value === url.value) qr.value = await toDataURL(value, { width: 480, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#0b1220', light: '#ffffff' } });
  },
  { immediate: true },
);

const copied = ref(false);
async function copy() {
  if (!url.value) return;
  try {
    await navigator.clipboard.writeText(url.value);
    copied.value = true;
    setTimeout(() => (copied.value = false), 2_500);
  } catch {
    copied.value = false;
  }
}

const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
async function share() {
  if (!url.value) return;
  try {
    await navigator.share({ title: `Taquilla · ${props.fixture}`, text: `Enlace para cobrar en la puerta: ${props.fixture}`, url: url.value });
  } catch {
    // Cancelado: nada.
  }
}

async function renew() {
  const ok = await confirmDialog({
    title: 'Sacar otro enlace',
    message: 'El enlace de ahora deja de valer al momento: quien lo tenga ya no podrá apuntar. Manda el nuevo a quien vaya a cobrar.',
    confirmLabel: 'Sacar otro',
  });
  if (ok) emit('create');
}

async function remove() {
  const ok = await confirmDialog({
    title: 'Quitar el enlace',
    message: 'Quien tenga el enlace ya no podrá ver ni apuntar la taquilla. Lo apuntado se queda.',
    confirmLabel: 'Quitar',
    danger: true,
  });
  if (ok) emit('remove');
}
</script>

<template>
  <Modal :open="open" :title="`Enlace para la puerta · ${fixture}`" size="md" @close="emit('close')">
    <div class="space-y-4">
      <p class="text-sm text-slate-600">
        Para quien cobre en la puerta, sin cuenta ni contraseña: lo abre en su móvil, inicia la recaudación el día del partido,
        toca un botón por cada persona que entra y cierra la taquilla al acabar. Solo ve la taquilla de este partido. Pueden
        usarlo dos personas a la vez (dos puertas): se suma todo.
      </p>
      <Alert v-if="error" kind="error">{{ error }}</Alert>
      <Alert v-if="!hasTicketTypes" kind="warning">
        Todavía no has preparado los tipos de entrada: desde la puerta no se pueden cambiar, así que solo se contarían las
        personas sin entrada.
        <button type="button" class="mt-1 block font-medium underline" @click="emit('prepare')">Preparar las entradas</button>
      </Alert>

      <template v-if="url">
        <div class="flex justify-center">
          <img v-if="qr" :src="qr" alt="Código QR del enlace de la puerta" class="aspect-square w-full max-w-60 rounded-lg border border-line" />
          <div v-else class="aspect-square w-full max-w-60 animate-pulse rounded-lg bg-surface-2" />
        </div>
        <p class="break-all rounded-lg bg-surface-2 px-3 py-2 text-center font-mono text-xs text-slate-700">{{ url }}</p>
        <p v-if="lastDayText" class="text-center text-xs text-slate-500">Vale hasta el {{ lastDayText }}, para cuadrar la caja con calma.</p>
        <div class="flex flex-wrap justify-center gap-2">
          <button type="button" class="btn-secondary" @click="copy">
            <Icon :icon="copied ? 'check' : 'copy'" class="h-3.5 w-3.5" />{{ copied ? 'Copiado' : 'Copiar el enlace' }}
          </button>
          <button v-if="canShare" type="button" class="btn-secondary" @click="share">
            <Icon icon="arrow-up-from-bracket" class="h-3.5 w-3.5" />Compartir
          </button>
        </div>
      </template>
      <p v-else class="text-sm text-slate-600">Este partido todavía no tiene enlace.</p>
    </div>

    <template #footer>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <template v-if="url">
          <button type="button" class="btn-ghost-danger mr-auto" :disabled="busy" @click="remove">Quitar el enlace</button>
          <button type="button" class="btn-ghost" :disabled="busy" v-busy="busy" @click="renew">Sacar otro</button>
          <button type="button" class="btn-primary" @click="emit('close')">Hecho</button>
        </template>
        <template v-else>
          <button type="button" class="btn-ghost" :disabled="busy" @click="emit('close')">Cancelar</button>
          <button type="button" class="btn-primary" v-busy="busy" :disabled="busy" @click="emit('create')">Sacar el enlace</button>
        </template>
      </div>
    </template>
  </Modal>
</template>
