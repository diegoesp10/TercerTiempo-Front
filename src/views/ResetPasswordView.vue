<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import { ApiError, errorMessage } from '@/api/http';
import PasswordChecklist from '@/components/auth/PasswordChecklist.vue';
import AuthPanel from '@/components/layout/AuthPanel.vue';
import Alert from '@/components/ui/Alert.vue';
import { useAuthStore } from '@/stores/auth';
import { PASSWORD_MAX_LENGTH, passwordLooksValid, tokenEmail } from '@/utils/password';

// La contraseña nueva con el enlace del correo, escrita dos veces y con las mismas reglas que al darse de alta. El token
// va detrás de # en el enlace: el navegador no lo manda al servidor al abrir la página ni a otras webs. Se lee una vez,
// sale de la dirección (y de esa entrada del historial) y solo viaja en el cuerpo de las dos peticiones. Recargar la
// página lo pierde: el enlace del correo sigue valiendo hasta que se use.
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

type State = 'checking' | 'ready' | 'invalid' | 'missing' | 'error' | 'done';
const token = readToken(route.hash);
const state = ref<State>(token ? 'checking' : 'missing');
const email = ref<string | null>(null);
const form = reactive({ newPassword: '', confirm: '' });
const show = ref(false);
const saving = ref(false);
const error = ref<string | null>(null);
const fieldErrors = ref<Record<string, string[]>>({});

function readToken(hash: string): string | null {
  let value = hash.replace(/^#/, '');
  try {
    value = decodeURIComponent(value);
  } catch {
    /* se queda tal cual: la API dirá que no vale */
  }
  return value || null;
}

async function check() {
  if (!token) return;
  state.value = 'checking';
  error.value = null;
  try {
    email.value = (await api.auth.checkPasswordReset(token)).email;
    state.value = 'ready';
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) state.value = 'invalid';
    else {
      error.value = errorMessage(e);
      state.value = 'error';
    }
  }
}

onMounted(async () => {
  if (route.hash) await router.replace({ name: 'reset-password' });
  await check();
});

const mismatch = computed(() => form.confirm.length > 0 && form.confirm !== form.newPassword);
const canSubmit = computed(() =>
  state.value === 'ready' && passwordLooksValid(form.newPassword, email.value) && form.confirm === form.newPassword);

async function submit() {
  if (!canSubmit.value || !token) return;
  saving.value = true;
  error.value = null;
  fieldErrors.value = {};
  try {
    await api.auth.resetPassword({ token, newPassword: form.newPassword, confirmNewPassword: form.confirm });
    Object.assign(form, { newPassword: '', confirm: '' });
    show.value = false;
    finish();
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) state.value = 'invalid';
    else if (e instanceof ApiError && Object.keys(e.fieldErrors).length) fieldErrors.value = e.fieldErrors;
    else error.value = errorMessage(e);
  } finally {
    saving.value = false;
  }
}

// La API ya ha cerrado todas las sesiones de la cuenta. Si la de este navegador era de esa cuenta, se olvida aquí también y
// se va a «Entrar» con el email escrito y el aviso. Con otra cuenta abierta en este navegador, esa sigue y el aviso sale aquí.
function finish() {
  const current = tokenEmail(auth.token)?.toLowerCase();
  if (auth.isAuthenticated && current && current !== email.value?.toLowerCase()) {
    state.value = 'done';
    return;
  }
  if (auth.isAuthenticated) auth.logout();
  auth.recoveryEmail = email.value;
  auth.passwordReset = true;
  void router.replace({ name: 'login' });
}
</script>

<template>
  <AuthPanel title="El rendimiento de tu equipo, partido a partido" subtitle="Para clubes, cuerpos técnicos y jugadores.">
    <h1 class="text-3xl font-bold text-slate-900">Contraseña nueva</h1>

    <p v-if="state === 'checking'" class="mt-6 flex items-center gap-2 text-sm text-slate-500" role="status">
      <Icon icon="spinner" class="h-4 w-4 animate-spin" />Comprobando el enlace…
    </p>

    <div v-else-if="state === 'missing' || state === 'invalid'" class="mt-6 space-y-4">
      <Alert kind="warning">
        <template v-if="state === 'missing'">
          Al enlace le falta una parte. Ábrelo desde el botón del correo o copia la dirección entera; si aun así no funciona, pide otro.
        </template>
        <template v-else>
          Este enlace ya no vale: dura una hora, solo se puede usar una vez y deja de valer si la contraseña ha cambiado después
          de pedirlo. Pide otro y usa el último que te llegue.
        </template>
      </Alert>
      <RouterLink :to="{ name: 'forgot-password' }" class="btn-primary w-full py-2.5">Pedir otro enlace</RouterLink>
    </div>

    <div v-else-if="state === 'error'" class="mt-6 space-y-4">
      <Alert kind="error">{{ error }}</Alert>
      <button type="button" class="btn-secondary w-full" @click="check">Volver a intentarlo</button>
    </div>

    <div v-else-if="state === 'done'" class="mt-6 space-y-4">
      <Alert kind="success">
        Contraseña cambiada para <strong class="break-all">{{ email }}</strong>. Sus sesiones se han cerrado en todos los dispositivos;
        en este navegador sigues dentro con tu otra cuenta.
      </Alert>
      <RouterLink to="/" class="btn-secondary w-full">Ir al inicio</RouterLink>
    </div>

    <template v-else>
      <p class="mt-1 text-sm text-slate-500">Escríbela dos veces. Al guardarla se cierran todas las sesiones abiertas con tu cuenta y entras con la nueva.</p>

      <form class="mt-6 space-y-4" novalidate @submit.prevent="submit">
        <Alert v-if="error" kind="error">{{ error }}</Alert>

        <div>
          <label class="label" for="reset-email">Cuenta</label>
          <input id="reset-email" :value="email ?? ''" type="email" autocomplete="username" readonly class="input bg-surface-2 text-slate-600" />
        </div>

        <div>
          <div class="flex items-center justify-between gap-2">
            <label class="label" for="new-password">Contraseña nueva</label>
            <button type="button" class="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800" :aria-pressed="show" @click="show = !show">
              <Icon :icon="show ? 'eye-slash' : 'eye'" class="h-3.5 w-3.5" />{{ show ? 'Ocultar' : 'Mostrar' }}
            </button>
          </div>
          <input
            id="new-password"
            v-model="form.newPassword"
            :type="show ? 'text' : 'password'"
            autocomplete="new-password"
            :maxlength="PASSWORD_MAX_LENGTH"
            required
            class="input"
            aria-describedby="new-password-rules"
          />
          <PasswordChecklist id="new-password-rules" :password="form.newPassword" :email="email" />
          <p v-for="message in fieldErrors.newPassword ?? []" :key="message" class="field-error">{{ message }}</p>
        </div>

        <div>
          <label class="label" for="confirm-password">Repite la contraseña nueva</label>
          <input
            id="confirm-password"
            v-model="form.confirm"
            :type="show ? 'text' : 'password'"
            autocomplete="new-password"
            :maxlength="PASSWORD_MAX_LENGTH"
            required
            class="input"
          />
          <p v-if="mismatch" class="field-error">No coincide con la contraseña nueva.</p>
          <p v-for="message in fieldErrors.confirmNewPassword ?? []" :key="message" class="field-error">{{ message }}</p>
        </div>

        <p v-for="message in fieldErrors.token ?? []" :key="message" class="field-error">{{ message }}</p>

        <button type="submit" class="btn-primary w-full py-2.5" v-busy="saving" :disabled="saving || !canSubmit">
          {{ saving ? 'Guardando…' : 'Guardar la contraseña nueva' }}
        </button>
      </form>
    </template>
  </AuthPanel>
</template>
