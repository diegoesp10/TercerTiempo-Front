<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useEventListener } from '@vueuse/core';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import InfoTip from '@/components/ui/InfoTip.vue';
import { useAuthStore } from '@/stores/auth';
import { tokenEmail } from '@/utils/password';

/**
 * «Verifica tu cuenta» en los ajustes (los del club y del técnico, y «Mi perfil» del jugador) mientras la cuenta no está
 * verificada: a qué correo llega el enlace (el de la cuenta, el del alta) y el botón para mandarlo. El enlace se abre en
 * otra pestaña: al volver a esta se pide la cuenta otra vez y, si ya está verificada, la tarjeta se va sola. Verificada
 * no sale; desde cuándo lo está va en los datos de la cuenta.
 */
const auth = useAuthStore();
const email = computed(() => tokenEmail(auth.token));
const unverified = computed(() => auth.isAuthenticated && !!auth.account && !auth.account.verifiedAt);

const sending = ref(false);
const sentTo = ref<string | null>(null);
const error = ref<string | null>(null);

// Otra cuenta en este navegador: lo de la anterior no vale.
watch(() => auth.sessionKey, () => {
  sentTo.value = null;
  error.value = null;
});

useEventListener(window, 'focus', () => {
  if (unverified.value) auth.refreshAccount().catch(() => undefined);
});

async function send() {
  sending.value = true;
  error.value = null;
  try {
    sentTo.value = (await api.auth.resendVerification()).email;
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    sending.value = false;
  }
}
</script>

<template>
  <section v-if="unverified" class="card border-warning-line" data-testid="verify-account-card">
    <div class="flex items-center gap-1">
      <h2 class="flex items-center gap-2 text-lg font-bold text-slate-900">
        <Icon icon="envelope" class="h-4 w-4 text-slate-500" />Verifica tu cuenta
      </h2>
      <InfoTip label="Por qué hay que verificar la cuenta">
        Darse de alta no basta: la cuenta queda verificada cuando abres el enlace del correo con el que te diste de alta.
        Desde entonces tu nombre sale con la insignia de verificado y desde cuándo lo estás, para que todos sepan que eres
        tú y que estás dentro de Atilen. El enlace dura 7 días y deja de valer si cambias la contraseña; puedes pedir otro
        cuando quieras (como mucho uno cada 2 minutos y 5 al día).
      </InfoTip>
    </div>

    <Alert v-if="sentTo" kind="success" class="mt-3">
      Te lo hemos mandado a <strong class="break-all">{{ sentTo }}</strong>. Abre el enlace del correo para verificar tu
      cuenta; si en unos minutos no lo ves, mira en el correo no deseado.
    </Alert>
    <Alert v-else kind="warning" class="mt-3">
      Tu cuenta aún no está verificada. Abre el enlace del correo que te mandamos al darte de alta o pide otro.
    </Alert>
    <Alert v-if="error" kind="error" class="mt-3">{{ error }}</Alert>

    <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
      <button type="button" class="btn-primary" v-busy="sending" :disabled="sending" @click="send">
        <Icon icon="paper-plane" class="h-3.5 w-3.5" />{{ sentTo ? 'Mandarlo otra vez' : 'Mandarme el correo' }}
      </button>
      <p v-if="email" class="min-w-0 text-sm text-slate-600">
        Llega a <strong class="break-all text-slate-900">{{ email }}</strong>, el correo de tu cuenta.
      </p>
    </div>
  </section>
</template>
