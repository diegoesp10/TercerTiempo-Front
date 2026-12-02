<script setup lang="ts">
import { reactive, ref } from 'vue';
import { api } from '@/api';
import { ApiError, errorMessage } from '@/api/http';
import AuthPanel from '@/components/layout/AuthPanel.vue';
import Alert from '@/components/ui/Alert.vue';
import { useAuthStore } from '@/stores/auth';
import { PASSWORD_RESET_LINK_VALID_FOR } from '@/utils/password';

// «¿Has olvidado tu contraseña?»: manda al email un enlace para poner una nueva. La API responde lo mismo exista o no la
// cuenta (así nadie averigua aquí qué emails tienen cuenta), por eso el aviso dice «si». Se llega desde «Entrar» o desde
// «Contraseña» en los ajustes, con el email ya escrito.
const auth = useAuthStore();
const form = reactive({ email: auth.recoveryEmail ?? '' });
auth.recoveryEmail = null;
const loading = ref(false);
const error = ref<string | null>(null);
const fieldErrors = ref<Record<string, string[]>>({});
const sentTo = ref<string | null>(null);

async function submit() {
  loading.value = true;
  error.value = null;
  fieldErrors.value = {};
  const email = form.email.trim();
  try {
    await api.auth.forgotPassword({ email });
    sentTo.value = email;
  } catch (e) {
    if (e instanceof ApiError && Object.keys(e.fieldErrors).length) fieldErrors.value = e.fieldErrors;
    else error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}

function writeAgain() {
  sentTo.value = null;
  error.value = null;
}
</script>

<template>
  <AuthPanel title="El rendimiento de tu equipo, partido a partido" subtitle="Para clubes, cuerpos técnicos y jugadores.">
    <h1 class="text-3xl font-bold text-slate-900">Recuperar la contraseña</h1>

    <template v-if="sentTo">
      <p class="mt-1 text-sm text-slate-500">Revisa tu correo.</p>
      <div class="mt-6 space-y-4">
        <Alert kind="success">
          Si <strong class="break-all">{{ sentTo }}</strong> es el email de una cuenta de Tercer Tiempo, te acabamos de mandar un
          enlace para poner una contraseña nueva.
        </Alert>
        <ul class="space-y-2 text-sm text-slate-600">
          <li class="flex gap-2"><Icon icon="clock" class="mt-1 h-3.5 w-3.5 shrink-0 text-slate-400" />El enlace vale durante {{ PASSWORD_RESET_LINK_VALID_FOR }} y una sola vez.</li>
          <li class="flex gap-2"><Icon icon="paper-plane" class="mt-1 h-3.5 w-3.5 shrink-0 text-slate-400" />Si en unos minutos no lo ves, mira en el correo no deseado. Si tampoco está ahí, comprueba el email y pide otro.</li>
          <li class="flex gap-2"><Icon icon="key" class="mt-1 h-3.5 w-3.5 shrink-0 text-slate-400" />Al poner la contraseña nueva se cierran todas las sesiones abiertas con tu cuenta.</li>
        </ul>
        <button type="button" class="btn-secondary w-full" @click="writeAgain">Escribir otro email o pedir otro enlace</button>
      </div>
    </template>

    <template v-else>
      <p class="mt-1 text-sm text-slate-500">Escribe el email con el que entras y te mandamos un enlace para poner una contraseña nueva.</p>

      <form class="mt-6 space-y-4" @submit.prevent="submit">
        <Alert v-if="error" kind="error">{{ error }}</Alert>

        <div>
          <label class="label" for="email">Email</label>
          <input id="email" v-model="form.email" type="email" autocomplete="email" required class="input" />
          <p v-for="message in fieldErrors.email ?? []" :key="message" class="field-error">{{ message }}</p>
        </div>

        <button type="submit" class="btn-primary w-full py-2.5" v-busy="loading" :disabled="loading || !form.email.trim()">
          {{ loading ? 'Mandando el enlace…' : 'Mandarme el enlace' }}
        </button>
      </form>
    </template>

    <p v-if="!auth.isAuthenticated" class="mt-6 text-center text-sm text-slate-500">
      ¿Te has acordado?
      <RouterLink :to="{ name: 'login' }" class="font-semibold text-accent-400 hover:underline">Entrar</RouterLink>
    </p>
  </AuthPanel>
</template>
