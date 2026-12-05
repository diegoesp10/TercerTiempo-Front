<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import { usePushStore } from '@/stores/push';
import { formatDate, formatKickoff } from '@/utils/format';
import { installApp, installAvailable } from '@/utils/serviceWorker';

// Notificaciones push de los avisos de la campanita en este dispositivo, qué tipos llegan y a qué dispositivos de la
// cuenta. Lo usan «Ajustes» y «Mi perfil» del jugador.
const push = usePushStore();

onMounted(() => {
  void push.load();
});

const status = computed(() => push.status);
const on = computed(() => status.value === 'on');
const canToggle = computed(() => status.value === 'on' || status.value === 'off');
// Mientras se activan o desactivan, el interruptor ya está en la posición pedida (con el anillo girando): se ve que el
// toque ha llegado aunque el navegador tarde unos segundos. Si falla, vuelve a donde estaba.
const switchedOn = computed(() => (push.step ? push.step !== 'disabling' : on.value));
const stepText = computed(() => {
  switch (push.step) {
    case 'permission':
      return 'Permite las notificaciones en el aviso del navegador.';
    case 'connecting':
      return 'Activando las notificaciones en este dispositivo… Puede tardar unos segundos.';
    case 'saving':
      return 'Guardando este dispositivo en tu cuenta…';
    case 'disabling':
      return 'Desactivando las notificaciones en este dispositivo…';
    default:
      return '';
  }
});
const kinds = computed(() => push.settings?.kinds ?? []);
const devices = computed(() => push.settings?.devices ?? []);
// Los tipos valen para todos los dispositivos de la cuenta: se enseñan si llegan a alguno.
const showKinds = computed(() => kinds.value.length > 0 && (on.value || devices.value.length > 0));

async function toggle() {
  testResult.value = null;
  if (on.value) await push.disable();
  else await push.enable();
}

const testResult = ref<{ ok: boolean; text: string } | null>(null);
async function sendTest() {
  testResult.value = null;
  const delivered = await push.sendTest();
  if (push.error) return;
  if (delivered) testResult.value = { ok: true, text: 'Enviada: te tiene que salir ahora en este dispositivo.' };
  // Sin suscripción después de la prueba: su servicio ya no la conocía y se ha quitado.
  else if (!push.subscription)
    testResult.value = {
      ok: false,
      text: 'El servicio de notificaciones de tu navegador ya no reconocía este dispositivo, así que se han desactivado aquí. Vuelve a activarlas.',
    };
  else
    testResult.value = {
      ok: false,
      text: 'No ha llegado. Prueba otra vez dentro de un momento; si sigue igual, desactívalas y vuelve a activarlas, y revisa que el navegador pueda mostrar notificaciones.',
    };
}

const installing = ref(false);
async function install() {
  installing.value = true;
  try {
    await installApp();
  } finally {
    installing.value = false;
  }
}
</script>

<template>
  <section class="card">
    <div class="flex items-start justify-between gap-4">
      <div class="min-w-0">
        <h2 class="flex items-center gap-2 text-lg font-bold text-slate-900"><Icon icon="bell" class="h-4 w-4 text-slate-500" />Notificaciones</h2>
        <p class="mt-1 text-sm text-slate-500">
          Los avisos de la campanita también como notificaciones en este dispositivo, aunque tengas Atilen cerrado: convocatorias,
          entrenamientos, sanciones…
        </p>
      </div>
      <button
        v-if="canToggle"
        type="button"
        role="switch"
        :aria-checked="on"
        :aria-busy="push.step ? 'true' : undefined"
        aria-label="Notificaciones en este dispositivo"
        class="relative mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition"
        :class="[switchedOn ? 'bg-action' : 'bg-slate-300', push.step ? 'cursor-progress' : 'disabled:cursor-not-allowed disabled:opacity-60']"
        :disabled="push.busy || push.loading || !push.settings"
        @click="toggle"
      >
        <span
          class="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white shadow transition"
          :class="switchedOn ? 'translate-x-5' : 'translate-x-0.5'"
        >
          <span v-if="push.step" class="busy-spinner h-3 w-3 text-action" aria-hidden="true" />
        </span>
      </button>
    </div>

    <div v-if="installAvailable" class="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface p-3">
      <p class="min-w-0 flex-1 basis-56 text-sm text-slate-600">Instala Atilen como una app: se abre desde el escritorio o la pantalla de inicio, a pantalla completa.</p>
      <button type="button" class="btn-secondary btn-sm" v-busy="installing" @click="install">
        <Icon icon="download" class="h-3.5 w-3.5" />Instalar la app
      </button>
    </div>

    <span v-if="push.loading && !push.settings" class="skeleton mt-4 block h-12" role="status" aria-label="Cargando las notificaciones…" />

    <template v-else>
      <Alert v-if="status === 'ios-install'" kind="info" class="mt-4">
        En iPhone y iPad las notificaciones solo llegan con Atilen añadido a la pantalla de inicio (iOS 16.4 o posterior). En Safari,
        toca Compartir <Icon icon="arrow-up-from-bracket" class="mx-0.5 h-3.5 w-3.5 align-[-2px]" aria-label="(el cuadrado con la flecha)" /> y luego
        «Añadir a pantalla de inicio»; abre la app desde ese icono y actívalas aquí.
      </Alert>
      <Alert v-else-if="status === 'ios-old'" kind="warning" class="mt-4">
        Para recibir notificaciones, el iPhone o el iPad necesita iOS 16.4 o posterior. Actualízalo en Ajustes › General › Actualización de software.
      </Alert>
      <Alert v-else-if="status === 'unsupported'" kind="warning" class="mt-4">
        Este navegador no puede recibir notificaciones. Prueba con Chrome, Edge, Firefox o Safari actualizados.
      </Alert>
      <Alert v-else-if="status === 'insecure'" kind="warning" class="mt-4">
        Las notificaciones solo funcionan con la web abierta de forma segura (con https).
      </Alert>
      <Alert v-else-if="status === 'unavailable'" kind="info" class="mt-4">
        Las notificaciones no están disponibles ahora mismo. Tus avisos siguen llegando a la campanita.
      </Alert>
      <Alert v-else-if="status === 'denied'" kind="warning" class="mt-4">
        Has bloqueado las notificaciones de Atilen en este navegador. Para activarlas, permítelas en los ajustes del sitio (el icono
        que hay junto a la dirección) y vuelve a esta página.
      </Alert>
      <p v-else-if="push.step" class="mt-3 flex items-start gap-2 text-sm font-medium text-slate-700" role="status">
        <span class="busy-spinner mt-0.5 text-action" aria-hidden="true" />
        <span class="min-w-0">{{ stepText }}</span>
      </p>
      <div v-else-if="on" class="mt-4 flex flex-wrap items-center gap-3">
        <p class="flex min-w-0 flex-1 basis-56 items-center gap-2 text-sm font-medium text-success-strong">
          <Icon icon="circle-check" class="h-4 w-4 shrink-0" />Activadas en este dispositivo.
        </p>
        <button type="button" class="btn-secondary btn-sm" v-busy="push.busy" @click="sendTest">
          <Icon icon="paper-plane" class="h-3.5 w-3.5" />Mandar una de prueba
        </button>
      </div>
      <p v-else-if="status === 'off'" class="mt-3 text-sm text-slate-500">
        Desactivadas en este dispositivo. Al activarlas, el navegador te pedirá permiso para mostrarlas.
      </p>
      <!-- Fuera del bloque de activadas: si la prueba descubre que la suscripción ya no existe, se desactivan y lo dice. -->
      <p v-if="testResult" class="mt-2 text-sm" :class="testResult.ok ? 'text-success-strong' : 'text-warning-strong'">{{ testResult.text }}</p>

      <Alert v-if="push.error" kind="error" class="mt-4">{{ push.error }}</Alert>

      <div v-if="showKinds" class="mt-6">
        <h3 class="text-sm font-semibold text-slate-900">Qué avisos te llegan</h3>
        <p class="mt-0.5 text-xs text-slate-500">En todos tus dispositivos. Lo que silencies sigue apareciendo en la campanita.</p>
        <ul class="mt-3 divide-y divide-line rounded-lg border border-line">
          <li v-for="kind in kinds" :key="kind.kind" class="flex items-start justify-between gap-4 px-3 py-2.5">
            <div class="min-w-0">
              <p class="text-sm font-medium text-slate-900">{{ kind.label }}</p>
              <p class="text-xs text-slate-500">{{ kind.description }}</p>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="kind.enabled"
              :aria-label="kind.label"
              class="relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition"
              :class="kind.enabled ? 'bg-action' : 'bg-slate-300'"
              @click="push.setKind(kind.kind, !kind.enabled)"
            >
              <span class="inline-block h-5 w-5 rounded-full bg-white shadow transition" :class="kind.enabled ? 'translate-x-5' : 'translate-x-0.5'" />
            </button>
          </li>
        </ul>
      </div>

      <div v-if="devices.length > 0" class="mt-6">
        <h3 class="text-sm font-semibold text-slate-900">Dispositivos que las reciben</h3>
        <ul class="mt-3 divide-y divide-line rounded-lg border border-line">
          <li v-for="device in devices" :key="device.id" class="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
            <Icon icon="mobile-screen-button" class="h-4 w-4 shrink-0 text-slate-500" />
            <div class="min-w-0 flex-1 basis-40">
              <p class="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
                <span class="min-w-0 break-words">{{ device.label }}</span>
                <Badge v-if="device.id === push.deviceId" tone="blue">Este</Badge>
              </p>
              <p class="text-xs text-slate-500">
                Desde el {{ formatDate(device.createdAt) }}<template v-if="device.lastPushAt"> · la última, {{ formatKickoff(device.lastPushAt) }}</template>
              </p>
            </div>
            <button type="button" class="btn-ghost-danger btn-sm px-2" :aria-label="`Dejar de mandar notificaciones a ${device.label}`" @click="push.removeDevice(device.id)">
              <Icon icon="trash" class="h-3.5 w-3.5" />Quitar
            </button>
          </li>
        </ul>
      </div>

      <p v-if="status !== 'ios-install' && status !== 'ios-old'" class="mt-4 flex items-start gap-2 text-xs text-slate-500">
        <Icon icon="circle-info" class="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>En iPhone y iPad solo llegan con Atilen añadido a la pantalla de inicio (iOS 16.4 o posterior): en Safari, Compartir y «Añadir a pantalla de inicio».</span>
      </p>
    </template>
  </section>
</template>
