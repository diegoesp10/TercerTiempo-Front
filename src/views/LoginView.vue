<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ApiError, errorMessage } from '@/api/http';
import AuthPanel from '@/components/layout/AuthPanel.vue';
import Alert from '@/components/ui/Alert.vue';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
// Permite probar las validaciones del servidor desde el login local sin cambiar el formulario de producción.
const backendTest = computed(() => import.meta.env.DEV && route.query.backendTest === '1');

// «Mantener la sesión iniciada»: marcado, la sesión sigue en este navegador mientras se use al menos una vez al mes;
// sin marcar (un ordenador compartido), se cierra al cerrar el navegador.
// Recién puesta la contraseña nueva con el enlace del correo, el email ya viene escrito y el aviso lo dice.
const passwordReset = auth.passwordReset;
const form = reactive({ email: (passwordReset && auth.recoveryEmail) || '', password: '', rememberMe: true });
auth.passwordReset = false;
auth.recoveryEmail = null;
const loading = ref(false);
const error = ref<string | null>(null);
const fieldErrors = ref<Record<string, string[]>>({});

async function submit() {
  loading.value = true;
  error.value = null;
  fieldErrors.value = {};
  try {
    await auth.login(form);
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/';
    await router.push(redirect);
  } catch (e) {
    error.value = errorMessage(e);
    if (e instanceof ApiError) fieldErrors.value = e.fieldErrors;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <AuthPanel title="El rendimiento de tu equipo, partido a partido" subtitle="Para clubes, cuerpos técnicos y jugadores.">
    <h1 class="text-3xl font-bold text-slate-900">Entrar</h1>
    <p class="mt-1 text-sm text-slate-500">Con la cuenta de tu club, de tu cuerpo técnico o de jugador.</p>

    <form class="mt-6 space-y-4" :novalidate="backendTest" @submit.prevent="submit">
      <Alert v-if="backendTest" kind="warning">Prueba del backend: la validación del navegador está desactivada.</Alert>
      <Alert v-if="error" kind="error">{{ error }}</Alert>
      <Alert v-else-if="passwordReset" kind="success">Contraseña cambiada y sesiones cerradas en todos los dispositivos. Entra con la nueva.</Alert>
      <Alert v-else-if="auth.expired" kind="info">Tu sesión ha caducado o ya no es válida: vuelve a entrar.</Alert>

      <div>
        <label class="label" for="email">Email</label>
        <input id="email" v-model="form.email" type="email" autocomplete="email" required class="input" />
        <p v-if="fieldErrors.email" class="field-error">{{ fieldErrors.email[0] }}</p>
      </div>

      <div>
        <div class="flex flex-wrap items-center justify-between gap-x-3">
          <label class="label" for="password">Contraseña</label>
          <RouterLink
            :to="{ name: 'forgot-password' }"
            class="mb-1 text-xs font-medium text-accent-400 hover:underline"
            @click="auth.recoveryEmail = form.email.trim() || null"
          >¿Has olvidado tu contraseña?</RouterLink>
        </div>
        <input id="password" v-model="form.password" type="password" autocomplete="current-password" required class="input" />
        <p v-if="fieldErrors.password" class="field-error">{{ fieldErrors.password[0] }}</p>
      </div>

      <div>
        <label class="flex items-center gap-2 text-sm text-slate-700">
          <input v-model="form.rememberMe" type="checkbox" class="h-4 w-4 accent-brand-500" />
          Mantener la sesión iniciada
        </label>
        <p class="mt-1 text-xs text-slate-500">
          {{ form.rememberMe
            ? 'En este navegador seguirás dentro mientras entres al menos una vez al mes.'
            : 'Tu sesión se cerrará al cerrar el navegador: mejor en un ordenador compartido.' }}
        </p>
      </div>

      <button type="submit" class="btn-primary w-full py-2.5" v-busy="loading" :disabled="loading">{{ loading ? 'Entrando…' : 'Entrar' }}</button>
    </form>

    <p class="mt-6 text-center text-sm text-slate-500">
      ¿Aún no tienes cuenta?
      <RouterLink to="/registro" class="font-semibold text-accent-400 hover:underline">Date de alta</RouterLink>
    </p>
  </AuthPanel>
</template>
