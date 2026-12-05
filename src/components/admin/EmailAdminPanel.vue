<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { adminApi } from '@/api/admin';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import InfoTip from '@/components/ui/InfoTip.vue';
import Spinner from '@/components/ui/Spinner.vue';
import type { EmailOutcome, EmailSetupDto, EmailTestDto } from '@/types/api';
import type { Tone } from '@/utils/format';

/**
 * El envío de correo de la app (verificar la cuenta, la contraseña olvidada, los cambios de horario a la federación):
 * cómo está configurado en este entorno y una prueba que manda en el momento un ejemplo de cada correo a la dirección que
 * se elija, para saber si salen y cómo se ven en la bandeja de entrada.
 */
const props = defineProps<{ token: string }>();
const emit = defineEmits<{ unauthorized: [] }>();

const setup = ref<EmailSetupDto | null>(null);
const error = ref<string | null>(null);
const to = ref('');
const sending = ref(false);
const result = ref<EmailTestDto | null>(null);

async function guard<T>(action: () => Promise<T>): Promise<T | undefined> {
  try {
    error.value = null;
    return await action();
  } catch (e) {
    if ((e as { status?: number }).status === 401) emit('unauthorized');
    else error.value = errorMessage(e);
    return undefined;
  }
}

async function load() {
  const value = await guard(() => adminApi.emailSetup(props.token));
  if (!value) return;
  setup.value = value;
  // En pruebas, la primera dirección completa de la lista; si solo hay dominios, el soporte de ese dominio.
  if (!to.value) {
    const address = value.onlyTo.find((entry) => !entry.startsWith('@'));
    const domain = value.onlyTo.find((entry) => entry.startsWith('@'));
    to.value = address ?? (domain ? `soporte${domain}` : '');
  }
}

async function send() {
  sending.value = true;
  result.value = null;
  const value = await guard(() => adminApi.sendTestEmails(props.token, to.value.trim()));
  sending.value = false;
  if (value) result.value = value;
}

const modes: Record<EmailSetupDto['mode'], { label: string; tone: Tone }> = {
  live: { label: 'Salen todos', tone: 'green' },
  test: { label: 'Pruebas', tone: 'blue' },
  folder: { label: 'No sale ninguno', tone: 'amber' },
};

// Lo que hay que hacer para que salgan, a la vista; la explicación de cada modo, tras la «i».
const todo = computed(() => {
  const value = setup.value;
  if (!value || value.problem) return null;
  if (value.mode === 'folder' && value.onlyTo.length > 0)
    return 'Para que salgan, pon el buzón y su contraseña de aplicación de Zoho en el .env de este entorno (TT_SMTP_USER y TT_SMTP_PASSWORD) y vuelve a arrancar la API. Mientras, se guardan en la carpeta de correos del servidor.';
  return null;
});

const outcomes: Record<EmailOutcome, { label: string; tone: Tone; icon: string }> = {
  Sent: { label: 'Enviado', tone: 'green', icon: 'circle-check' },
  Saved: { label: 'En la carpeta', tone: 'amber', icon: 'triangle-exclamation' },
  Failed: { label: 'No ha salido', tone: 'red', icon: 'circle-xmark' },
};

const outcomeIcon: Record<EmailOutcome, string> = { Sent: 'text-success', Saved: 'text-warning', Failed: 'text-danger' };

const summary = computed(() => {
  const value = result.value;
  if (!value) return null;
  const sent = value.results.filter((r) => r.outcome === 'Sent').length;
  if (sent === value.results.length)
    return { kind: 'success' as const, text: `El servidor ha aceptado los ${sent} correos para ${value.to}. Mira la bandeja de entrada y, si no están, el spam.` };
  if (value.results.some((r) => r.outcome === 'Failed'))
    return { kind: 'error' as const, text: `No han salido todos los correos para ${value.to}: mira por qué en cada uno.` };
  return { kind: 'warning' as const, text: `Los correos para ${value.to} se han guardado en la carpeta del servidor, sin mandar.` };
});

onMounted(load);
</script>

<template>
  <div class="space-y-6">
    <section class="card">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="text-base font-semibold text-slate-900">Envío de correo</h2>
        <InfoTip label="Cómo funciona el envío de correo">
          La app manda por el servidor de correo (SMTP) el enlace para verificar la cuenta, el de la contraseña olvidada, el aviso de
          contraseña cambiada y los cambios de horario a la federación. «Salen todos»: llegan a cualquier dirección. «Pruebas»: solo
          salen los correos a las direcciones o dominios de la lista, para que las cuentas inventadas nunca reciban nada; los demás se
          guardan en la carpeta de correos del servidor. «No sale ninguno»: todos a la carpeta. El buzón y su contraseña nunca se
          enseñan aquí.
        </InfoTip>
        <Badge v-if="setup" :tone="setup.problem ? 'red' : modes[setup.mode].tone">{{ setup.problem ? 'Sin configurar' : modes[setup.mode].label }}</Badge>
      </div>

      <Alert v-if="error" kind="error" class="mt-4">{{ error }}</Alert>
      <Spinner v-if="!setup && !error" />

      <template v-if="setup">
        <Alert v-if="setup.problem" kind="error" class="mt-4">No puede salir ningún correo: {{ setup.problem }}.</Alert>
        <Alert v-else-if="todo" kind="warning" class="mt-4">{{ todo }}</Alert>

        <dl class="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
          <dt class="text-slate-500">Servidor</dt>
          <dd class="min-w-0 break-words font-medium text-slate-900">{{ setup.server ?? '—' }}</dd>
          <dt class="text-slate-500">Remitente</dt>
          <dd class="min-w-0 break-words font-medium text-slate-900">{{ setup.sender || '—' }}</dd>
          <dt class="text-slate-500">Las respuestas, a</dt>
          <dd class="min-w-0 break-words font-medium text-slate-900">{{ setup.replyTo ?? setup.sender ?? '—' }}</dd>
          <template v-if="setup.onlyTo.length > 0">
            <dt class="text-slate-500">En pruebas, solo a</dt>
            <dd class="min-w-0 break-words font-medium text-slate-900">{{ setup.onlyTo.join(', ') }}</dd>
          </template>
          <dt class="text-slate-500">Buzón del servidor</dt>
          <dd class="flex min-w-0 items-center gap-1.5 font-medium text-slate-900">
            <Icon :icon="setup.hasCredentials ? 'circle-check' : 'circle-xmark'" class="h-3.5 w-3.5 shrink-0" :class="setup.hasCredentials ? 'text-success' : 'text-slate-400'" />
            {{ setup.hasCredentials ? 'Puesto' : 'Sin poner' }}
          </dd>
        </dl>
      </template>
    </section>

    <section class="card">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="text-base font-semibold text-slate-900">Probar el envío</h2>
        <InfoTip label="Qué manda la prueba">
          Manda en el momento un ejemplo de cada correo de la app (verificar la cuenta, contraseña nueva, contraseña cambiada y cambio de
          horario a la federación) a la dirección que escribas, con «Prueba ·» delante del asunto. Sus enlaces no sirven: no cambian
          nada. Así ves si salen y cómo se ven en tu programa de correo.
        </InfoTip>
      </div>

      <form class="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end" @submit.prevent="send">
        <label class="block min-w-0">
          <span class="label">Mandar a</span>
          <input v-model="to" type="email" class="input" maxlength="254" required placeholder="soporte@atilen.com" autocomplete="email" />
        </label>
        <button type="submit" class="btn-primary" :disabled="sending || !to.trim()">
          <Icon :icon="sending ? 'spinner' : 'paper-plane'" :spin="sending" class="mr-1.5 h-3.5 w-3.5" />{{ sending ? 'Mandando…' : 'Mandar las pruebas' }}
        </button>
      </form>

      <template v-if="result">
        <Alert v-if="summary" :kind="summary.kind" class="mt-4">{{ summary.text }}</Alert>
        <ul class="mt-4 divide-y divide-line">
          <li v-for="sample in result.results" :key="sample.template" class="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
            <Icon :icon="outcomes[sample.outcome].icon" class="mt-0.5 h-4 w-4 shrink-0" :class="outcomeIcon[sample.outcome]" />
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-sm font-semibold text-slate-900">{{ sample.template }}</h3>
                <Badge :tone="outcomes[sample.outcome].tone">{{ outcomes[sample.outcome].label }}</Badge>
              </div>
              <p class="mt-0.5 break-words text-xs text-slate-500">{{ sample.subject }}</p>
              <p class="mt-1 break-words text-sm text-slate-700">{{ sample.detail }}</p>
            </div>
          </li>
        </ul>
      </template>
    </section>
  </div>
</template>
