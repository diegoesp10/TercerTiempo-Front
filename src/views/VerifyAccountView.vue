<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import { ApiError, errorMessage } from '@/api/http';
import VerifiedBadge from '@/components/clubs/VerifiedBadge.vue';
import AuthPanel from '@/components/layout/AuthPanel.vue';
import Alert from '@/components/ui/Alert.vue';
import InfoTip from '@/components/ui/InfoTip.vue';
import { useAuthStore } from '@/stores/auth';
import type { AccountType, AccountVerifiedDto } from '@/types/api';

// El enlace del correo que llega al terminar el alta: abrirlo verifica la cuenta (club, cuerpo técnico o jugador) desde
// ese momento. Como el de la contraseña, el token va detrás de #: se lee una vez, sale de la dirección y solo viaja en el
// cuerpo de la petición. No hace falta sesión (se abre desde el programa de correo, en cualquier navegador).
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

type State = 'verifying' | 'done' | 'invalid' | 'missing' | 'error';
const token = readToken(route.hash);
const state = ref<State>(token ? 'verifying' : 'missing');
const verified = ref<AccountVerifiedDto | null>(null);
const error = ref<string | null>(null);

const kinds: Record<AccountType, 'club' | 'coach' | 'player'> = { Club: 'club', Coach: 'coach', Player: 'player' };
const fullDate = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

function readToken(hash: string): string | null {
  let value = hash.replace(/^#/, '');
  try {
    value = decodeURIComponent(value);
  } catch {
    /* se queda tal cual: la API dirá que no vale */
  }
  return value || null;
}

async function verify() {
  if (!token) return;
  state.value = 'verifying';
  error.value = null;
  try {
    const result = await api.auth.verifyAccount(token);
    verified.value = result;
    state.value = 'done';
    // Si la cuenta abierta en este navegador es la que se acaba de verificar, el aviso de arriba desaparece ya.
    if (auth.account && auth.account.type === result.type && auth.displayName === result.name)
      auth.setAccount({ ...auth.account, verifiedAt: result.verifiedAt });
  } catch (e) {
    if (e instanceof ApiError && (e.status === 409 || e.status === 400)) state.value = 'invalid';
    else {
      error.value = errorMessage(e);
      state.value = 'error';
    }
  }
}

onMounted(async () => {
  if (route.hash) await router.replace({ name: 'verify-account' });
  await verify();
});
</script>

<template>
  <AuthPanel title="Todo tu club, del vestuario a la taquilla" subtitle="Para clubes, cuerpos técnicos y jugadores.">
    <h1 class="text-3xl font-bold text-slate-900">Verificar la cuenta</h1>

    <p v-if="state === 'verifying'" class="mt-6 flex items-center gap-2 text-sm text-slate-500" role="status">
      <Icon icon="spinner" class="h-4 w-4 animate-spin" />Comprobando el enlace…
    </p>

    <div v-else-if="state === 'done' && verified" class="mt-6 space-y-5">
      <div class="verify-done flex items-center gap-4 rounded-2xl border border-line bg-brand-500/10 p-4 sm:p-5" role="status">
        <VerifiedBadge :since="verified.verifiedAt" :name="verified.name" :kind="kinds[verified.type]" size="xl" class="verify-seal" />
        <div class="min-w-0">
          <p class="font-display text-lg font-extrabold leading-tight text-slate-900">Cuenta verificada</p>
          <p class="break-words text-sm font-medium text-slate-700">{{ verified.name }}</p>
          <p class="mt-0.5 text-xs text-slate-500">
            Desde el <time :datetime="verified.verifiedAt">{{ fullDate.format(new Date(verified.verifiedAt)) }}</time>
          </p>
        </div>
      </div>
      <p class="flex items-center gap-1.5 text-sm text-slate-600">
        Tu nombre ya sale con la insignia de verificado.
        <InfoTip label="Qué significa la insignia">
          La ven todos junto a tu nombre (en el buscador, en las fichas y en los equipos) y, al pasar el ratón o al pulsarla,
          dice desde cuándo estás verificado. Así saben que eres tú y que estás dentro de Tercer Tiempo.
        </InfoTip>
      </p>
      <RouterLink v-if="auth.isAuthenticated" to="/" class="btn-primary w-full py-2.5">Ir al inicio</RouterLink>
      <RouterLink v-else :to="{ name: 'login' }" class="btn-primary w-full py-2.5">Entrar</RouterLink>
    </div>

    <div v-else-if="state === 'missing' || state === 'invalid'" class="mt-6 space-y-4">
      <Alert kind="warning">
        <span class="inline-flex flex-wrap items-center gap-1.5">
          <template v-if="state === 'missing'">Al enlace le falta una parte: ábrelo desde el botón del correo o copia la dirección entera.</template>
          <template v-else>Este enlace ya no vale: entra en tu cuenta y pide otro correo.</template>
          <InfoTip v-if="state === 'invalid'" label="Por qué ya no vale">
            El enlace para verificar la cuenta dura 7 días y deja de valer si cambias la contraseña. Si ya habías verificado la
            cuenta, sigue verificada: no hace falta otro.
          </InfoTip>
        </span>
      </Alert>
      <RouterLink v-if="auth.isAuthenticated" to="/" class="btn-primary w-full py-2.5">Ir al inicio</RouterLink>
      <RouterLink v-else :to="{ name: 'login' }" class="btn-primary w-full py-2.5">Entrar</RouterLink>
    </div>

    <div v-else-if="state === 'error'" class="mt-6 space-y-4">
      <Alert kind="error">{{ error }}</Alert>
      <button type="button" class="btn-secondary w-full" @click="verify">Volver a intentarlo</button>
    </div>
  </AuthPanel>
</template>

<style scoped>
/* La tarjeta de «verificada» entra con un pequeño salto del sello; sin animación si el sistema lo pide. */
@media (prefers-reduced-motion: no-preference) {
  .verify-done {
    animation: verify-done-in 220ms ease-out;
  }
  .verify-done :deep(.verify-seal) {
    animation: verify-seal-in 520ms cubic-bezier(0.34, 1.56, 0.64, 1);
  }
}

@keyframes verify-done-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}

@keyframes verify-seal-in {
  from {
    transform: scale(0.4) rotate(-60deg);
  }
}
</style>
