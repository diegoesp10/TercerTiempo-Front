<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import InfoTip from '@/components/ui/InfoTip.vue';
import { useAdminSessionStore } from '@/stores/adminSession';
import { useAuthStore } from '@/stores/auth';
import { tokenEmail } from '@/utils/password';

/**
 * Banda bajo la cabecera mientras la cuenta no está verificada: darse de alta no basta, hay que abrir el enlace del
 * correo que llegó al terminar el alta (dice a qué dirección). Desde aquí se pide otro (no llegó o caducó). Se puede
 * apartar hasta que se recargue la página. En la página del propio enlace no sale, ni en Ajustes ni en «Mi perfil», que
 * llevan su tarjeta «Verifica tu cuenta».
 */
const auth = useAuthStore();
const admin = useAdminSessionStore();
const route = useRoute();
const email = computed(() => tokenEmail(auth.token));
const PAGES_WITH_CARD = new Set(['verify-account', 'settings', 'my-profile']);

const hidden = ref(false);
const sending = ref(false);
const sentTo = ref<string | null>(null);
const error = ref<string | null>(null);

const show = computed(
  () => auth.isAuthenticated && !admin.isActive && !!auth.account && !auth.account.verifiedAt && !hidden.value && !PAGES_WITH_CARD.has(String(route.name)),
);

// Otra cuenta en este navegador: lo de la anterior no vale.
watch(() => auth.sessionKey, () => {
  hidden.value = false;
  sentTo.value = null;
  error.value = null;
});

async function resend() {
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
  <div v-if="show" class="border-b border-info-line bg-info-soft" role="status">
    <div class="mx-auto flex w-full max-w-page flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2 text-sm text-info-strong sm:px-6 lg:px-10">
      <Icon icon="envelope" class="hidden h-4 w-4 shrink-0 sm:block" />
      <span class="min-w-0 flex-1 basis-56">
        <template v-if="sentTo">
          Te hemos mandado el correo a <strong class="break-all">{{ sentTo }}</strong>: abre el enlace para verificar tu cuenta.
        </template>
        <template v-else>
          <strong>Verifica tu cuenta:</strong> abre el enlace del correo que te mandamos al darte de alta<template v-if="email">
            a <strong class="break-all">{{ email }}</strong></template>.
        </template>
        <InfoTip label="Por qué hay que verificar la cuenta" class="ml-1 align-middle">
          Darse de alta no basta: la cuenta queda verificada cuando abres el enlace del correo con el que te diste de alta.
          Desde entonces tu nombre sale con la insignia de verificado y desde cuándo lo estás, para que todos sepan que eres
          tú y que estás dentro de Atilen. El enlace dura 7 días; si no te llegó, mira en el correo no deseado o pide
          otro (como mucho uno cada 2 minutos).
        </InfoTip>
      </span>
      <span v-if="error" class="w-full text-danger-strong sm:order-last" role="alert">{{ error }}</span>
      <div class="flex shrink-0 items-center gap-2">
        <button type="button" class="font-semibold underline hover:no-underline disabled:opacity-60" v-busy="sending" :disabled="sending" @click="resend">
          {{ sending ? 'Mandando…' : sentTo ? 'Mandarlo otra vez' : 'Mandarme otro correo' }}
        </button>
        <button type="button" class="-mr-1 rounded p-1 text-info-strong/70 hover:text-info-strong" aria-label="Ocultar el aviso" @click="hidden = true">
          <Icon icon="xmark" class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  </div>
</template>
