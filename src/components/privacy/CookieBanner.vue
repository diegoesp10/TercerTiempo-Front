<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, useId, watch } from 'vue';
import { useResizeObserver } from '@vueuse/core';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import InfoTip from '@/components/ui/InfoTip.vue';
import Modal from '@/components/ui/Modal.vue';
import { globalPrivacyControl, useConsentStore, type OptionalCategory } from '@/stores/consent';
import type { ConsentAction, CookieCategory } from '@/types/api';

/**
 * Cookies en dos piezas:
 * - el aviso, una tarjeta flotante (abajo a la derecha en escritorio, abajo a todo lo ancho en móvil) mientras no se
 *   elija con la versión vigente de la política: personalizar, rechazar todo o aceptar todo, y rechazar pesa lo mismo que
 *   aceptar. No lleva velo: se puede seguir leyendo mientras se decide, y el pie le deja sitio;
 * - las preferencias, una ventana con una fila por categoría y su interruptor: las necesarias y las de preferencias no se
 *   pueden apagar (están exentas) y la analítica propia arranca apagada. Se llega desde el aviso o desde «Preferencias de
 *   cookies» del pie de página, en cualquier momento. Lo que guarda cada categoría va tras su «i».
 */
const consent = useConsentStore();
const saving = ref(false);
const error = ref<string | null>(null);
const choices = reactive<Record<OptionalCategory, boolean>>({ Analytics: false });
const gpc = globalPrivacyControl();

const panel = ref<HTMLElement | null>(null);
const heading = ref<HTMLElement | null>(null);
const customize = ref<HTMLButtonElement | null>(null);
const titleId = useId();
const textId = useId();
let returnFocus: HTMLElement | null = null;

interface CategoryRow {
  value: CookieCategory;
  title: string;
  text: string;
  /** La categoría opcional que gobierna su interruptor; sin ella, va siempre. */
  optional: OptionalCategory | null;
}

const categories: CategoryRow[] = [
  { value: 'Necessary', title: 'Necesarias', text: 'Tu sesión, la seguridad y esta misma elección. Sin ellas la web no funciona.', optional: null },
  { value: 'Preferences', title: 'Preferencias', text: 'Lo que eliges tú: tema claro u oscuro, la temporada que consultas, tu club primero.', optional: null },
  { value: 'Analytics', title: 'Analítica propia', text: 'Qué páginas, búsquedas y botones se usan más, para mejorar la web. Los datos se quedan en Atilen.', optional: 'Analytics' },
];

const byCategory = computed(() => {
  const cookies = consent.policy?.cookies ?? [];
  return Object.fromEntries(categories.map((c) => [c.value, cookies.filter((k) => k.category === c.value)]));
});

const stateLabel = (row: CategoryRow) => (!row.optional ? 'Siempre activas' : choices[row.optional] ? 'Activada' : 'Desactivada');

watch(
  () => consent.preferencesOpen,
  async (open, wasOpen) => {
    if (open) {
      error.value = null;
      choices.Analytics = consent.analyticsAllowed;
      returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      await nextTick();
      heading.value?.focus();
    } else if (wasOpen) {
      // Sin elegir todavía se vuelve al aviso, a «Personalizar»; si no, a quien abrió la ventana (el enlace del pie).
      const target = returnFocus;
      returnFocus = null;
      await nextTick();
      if (consent.needsBanner) customize.value?.focus();
      else if (target?.isConnected) target.focus();
    }
  },
  { immediate: true },
);

// Lo que ocupa el aviso, para que el final de la página y lo que flota abajo (la subida de vídeo) no queden debajo.
useResizeObserver(panel, (entries) => {
  const height = entries[0]?.borderBoxSize?.[0]?.blockSize ?? entries[0]?.contentRect.height ?? 0;
  document.documentElement.style.setProperty('--cookie-panel-h', `${Math.ceil(height)}px`);
});
watch(panel, (element) => {
  if (!element) document.documentElement.style.removeProperty('--cookie-panel-h');
});
onBeforeUnmount(() => document.documentElement.style.removeProperty('--cookie-panel-h'));

function close() {
  consent.closePreferences();
}

async function choose(action: ConsentAction) {
  saving.value = true;
  error.value = null;
  try {
    await consent.choose(action, choices.Analytics);
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Transition name="cookie-panel">
    <section
      v-if="consent.bannerVisible"
      ref="panel"
      class="fixed inset-x-2 bottom-2 z-40 max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-card sm:inset-x-4 sm:bottom-4 sm:mx-auto sm:max-w-xl lg:inset-x-auto lg:right-6 lg:bottom-6 lg:mx-0 lg:w-[26rem] lg:max-w-none"
      role="dialog"
      :aria-labelledby="titleId"
      :aria-describedby="textId"
      data-no-track
      data-testid="cookie-panel"
    >
      <h2 :id="titleId" class="text-base font-bold text-slate-900">Cookies en Atilen</h2>
      <p :id="textId" class="mt-2 text-sm leading-relaxed text-slate-600">
        Usamos lo necesario para que la web funcione y recuerde tus preferencias. Con tu permiso, también medimos qué
        páginas, búsquedas y botones se usan más, con datos que se quedan en Atilen. Más en la
        <RouterLink to="/cookies" class="font-semibold text-accent-400 hover:underline">política de cookies</RouterLink>.
      </p>
      <!-- Por debajo de 360 px, uno debajo de otro: dos en fila partirían «Rechazar todo» en dos líneas. -->
      <div class="mt-4 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
        <button ref="customize" type="button" class="btn-secondary min-[360px]:col-span-2" :disabled="saving" @click="consent.openPreferences()">Personalizar</button>
        <button type="button" class="btn-secondary" :disabled="saving" @click="choose('RejectAll')">Rechazar todo</button>
        <button type="button" class="btn-primary" :disabled="saving" @click="choose('AcceptAll')">Aceptar todo</button>
      </div>
      <p v-if="error" class="mt-3 text-sm text-danger" role="alert">{{ error }}</p>
    </section>
  </Transition>

  <Modal :open="consent.preferencesOpen" title="Preferencias de cookies" size="md" @close="close">
    <template #header>
      <h2 ref="heading" tabindex="-1" class="text-lg font-bold text-slate-900 focus:outline-none">Preferencias de cookies</h2>
    </template>

    <div data-no-track data-testid="cookie-preferences">
      <p class="flex items-start gap-1.5 text-sm text-slate-600">
        <span class="min-w-0">Elige qué puede guardar Atilen en este navegador.</span>
        <InfoTip class="-my-1 shrink-0" label="Qué cookies usa Atilen">
          Solo las de Atilen: ninguna de publicidad ni de terceros. Puedes cambiar tu elección cuando quieras desde
          «Preferencias de cookies», en el pie de la página.
        </InfoTip>
      </p>
      <p v-if="gpc" class="mt-3 rounded-lg border border-info-line bg-info-soft px-3 py-2 text-xs text-info-strong" data-testid="gpc-note">
        Tu navegador pide que no se te siga (Control Global de Privacidad): la analítica queda apagada salvo que la actives tú.
      </p>

      <ul class="mt-2 divide-y divide-line">
        <li v-for="row in categories" :key="row.value" class="flex items-center gap-3 py-2.5">
          <div class="flex min-w-0 flex-1 items-center gap-0.5">
            <span :id="`${titleId}-${row.value}`" class="text-sm font-semibold text-slate-900">{{ row.title }}</span>
            <InfoTip :label="`Qué guarda «${row.title}»`">
              <p>{{ row.text }}</p>
              <ul v-if="byCategory[row.value]?.length" class="mt-2 space-y-1 border-t border-line pt-2">
                <li v-for="cookie in byCategory[row.value]" :key="cookie.id">
                  {{ cookie.purpose }}
                  <span class="block text-slate-500">{{ cookie.duration }}</span>
                </li>
              </ul>
            </InfoTip>
            <span :id="`${titleId}-${row.value}-text`" class="sr-only">{{ row.text }}</span>
          </div>
          <span class="hidden text-xs text-slate-500 sm:inline" aria-hidden="true">{{ stateLabel(row) }}</span>
          <button
            type="button"
            role="switch"
            :aria-checked="row.optional ? choices[row.optional] : true"
            :aria-labelledby="`${titleId}-${row.value}`"
            :aria-describedby="`${titleId}-${row.value}-text`"
            :disabled="!row.optional || saving"
            class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition motion-reduce:transition-none"
            :class="[
              !row.optional || choices[row.optional] ? 'bg-action' : 'bg-slate-300',
              !row.optional ? 'cursor-not-allowed opacity-60' : '',
            ]"
            @click="row.optional && (choices[row.optional] = !choices[row.optional])"
          >
            <span
              class="inline-block h-5 w-5 rounded-full bg-white shadow transition motion-reduce:transition-none"
              :class="!row.optional || choices[row.optional] ? 'translate-x-5' : 'translate-x-0.5'"
            />
          </button>
        </li>
      </ul>

      <Alert v-if="error" kind="error" class="mt-3">{{ error }}</Alert>
      <p class="mt-2 text-xs">
        <RouterLink to="/cookies" class="font-semibold text-accent-400 hover:underline" @click="close">Ver la política de cookies</RouterLink>
      </p>
    </div>

    <template #footer>
      <!-- Rechazar pesa lo mismo que aceptar. Por debajo de 360 px, uno debajo de otro; en móvil, dos y uno; desde sm, en
           una fila. -->
      <div class="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:flex sm:justify-end" data-no-track>
        <button type="button" class="btn-secondary" :disabled="saving" @click="choose('RejectAll')">Rechazar todo</button>
        <button type="button" class="btn-secondary" :disabled="saving" @click="choose('AcceptAll')">Aceptar todo</button>
        <button type="button" class="btn-primary min-[360px]:col-span-2" :disabled="saving" @click="choose('Custom')">Guardar preferencias</button>
      </div>
    </template>
  </Modal>
</template>

<style scoped>
.cookie-panel-enter-active,
.cookie-panel-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.cookie-panel-enter-from,
.cookie-panel-leave-to {
  opacity: 0;
  transform: translateY(0.75rem);
}
@media (prefers-reduced-motion: reduce) {
  .cookie-panel-enter-active,
  .cookie-panel-leave-active {
    transition: none;
  }
}
</style>
