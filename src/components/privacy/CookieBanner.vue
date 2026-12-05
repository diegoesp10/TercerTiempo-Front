<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, useId, watch } from 'vue';
import { useEventListener, useResizeObserver } from '@vueuse/core';
import { errorMessage } from '@/api/http';
import { globalPrivacyControl, useConsentStore, type OptionalCategory } from '@/stores/consent';
import type { ConsentAction, CookieCategory } from '@/types/api';

/**
 * Cookies en una tarjeta flotante (abajo a la derecha en escritorio, abajo a todo lo ancho en móvil) con dos caras:
 * - el aviso, mientras no se elija con la versión vigente de la política: personalizar, rechazar todo o aceptar todo,
 *   y rechazar pesa lo mismo que aceptar;
 * - las preferencias, por categorías con su interruptor: las necesarias y las de preferencias no se pueden apagar
 *   (están exentas) y la analítica propia arranca apagada. Se llega desde el aviso o desde «Preferencias de cookies»
 *   del pie de página, en cualquier momento.
 * No tapa la página con un velo: se puede seguir leyendo mientras se decide.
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
      if (!returnFocus && document.activeElement instanceof HTMLElement && !panel.value?.contains(document.activeElement)) {
        returnFocus = document.activeElement;
      }
      await nextTick();
      heading.value?.focus();
    } else if (wasOpen && consent.needsBanner) {
      // De vuelta al aviso: el foco, en «Personalizar», que es de donde se venía.
      await nextTick();
      customize.value?.focus();
    }
  },
  { immediate: true },
);

watch(
  () => consent.panelVisible,
  (visible) => {
    if (visible) return;
    // Al cerrar del todo, el foco vuelve a quien abrió el panel (el enlace del pie, por ejemplo).
    const target = returnFocus;
    returnFocus = null;
    if (target?.isConnected) target.focus();
  },
);

// Lo que ocupa la tarjeta, para que el final de la página y lo que flota abajo (la subida de vídeo) no queden debajo.
useResizeObserver(panel, (entries) => {
  const height = entries[0]?.borderBoxSize?.[0]?.blockSize ?? entries[0]?.contentRect.height ?? 0;
  document.documentElement.style.setProperty('--cookie-panel-h', `${Math.ceil(height)}px`);
});
watch(panel, (element) => {
  if (!element) document.documentElement.style.removeProperty('--cookie-panel-h');
});
onBeforeUnmount(() => document.documentElement.style.removeProperty('--cookie-panel-h'));

useEventListener(document, 'keydown', (event: KeyboardEvent) => {
  if (event.key === 'Escape' && consent.preferencesOpen && !event.defaultPrevented) close();
});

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
      v-if="consent.panelVisible"
      ref="panel"
      class="fixed inset-x-2 bottom-2 z-40 max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-card sm:inset-x-4 sm:bottom-4 sm:mx-auto sm:max-w-xl lg:inset-x-auto lg:right-6 lg:bottom-6 lg:mx-0 lg:w-[26rem] lg:max-w-none"
      role="dialog"
      :aria-labelledby="titleId"
      :aria-describedby="textId"
      data-no-track
      data-testid="cookie-panel"
    >
      <template v-if="!consent.preferencesOpen">
        <h2 :id="titleId" class="text-base font-bold text-slate-900">Cookies en Atilen</h2>
        <p :id="textId" class="mt-2 text-sm leading-relaxed text-slate-600">
          Usamos lo necesario para que la web funcione y recuerde tus preferencias. Con tu permiso, también medimos qué
          páginas, búsquedas y botones se usan más, con datos que se quedan en Atilen. Más en la
          <RouterLink to="/cookies" class="font-semibold text-accent-400 hover:underline">política de cookies</RouterLink>.
        </p>
        <div class="mt-4 grid grid-cols-2 gap-2">
          <button ref="customize" type="button" class="btn-secondary col-span-2" :disabled="saving" @click="consent.openPreferences()">Personalizar</button>
          <button type="button" class="btn-secondary" :disabled="saving" @click="choose('RejectAll')">Rechazar todo</button>
          <button type="button" class="btn-primary" :disabled="saving" @click="choose('AcceptAll')">Aceptar todo</button>
        </div>
      </template>

      <template v-else>
        <div class="flex items-center gap-2">
          <button
            v-if="consent.needsBanner"
            type="button"
            class="btn-ghost -ml-2 px-2 py-1"
            aria-label="Volver al aviso"
            @click="close"
          >
            <Icon icon="arrow-left" class="h-4 w-4" />
          </button>
          <h2 :id="titleId" ref="heading" tabindex="-1" class="text-base font-bold text-slate-900 focus:outline-none">Preferencias de cookies</h2>
          <button v-if="!consent.needsBanner" type="button" class="btn-ghost -mr-2 ml-auto px-2 py-1" aria-label="Cerrar" @click="close">
            <Icon icon="xmark" class="h-4 w-4" />
          </button>
        </div>
        <p :id="textId" class="mt-2 text-sm leading-relaxed text-slate-600">
          Elige qué puede guardar Atilen en tu navegador. No usamos cookies de publicidad ni de terceros. Puedes cambiarlo
          cuando quieras desde «Preferencias de cookies», en el pie de la página.
        </p>
        <p v-if="gpc" class="mt-3 rounded-lg border border-info-line bg-info-soft px-3 py-2 text-xs text-info-strong" data-testid="gpc-note">
          Tu navegador pide que no se te siga (Control Global de Privacidad): la analítica queda apagada salvo que la actives tú.
        </p>

        <ul class="mt-4 divide-y divide-line border-y border-line">
          <li v-for="row in categories" :key="row.value" class="py-3">
            <div class="flex items-center justify-between gap-4">
              <div class="min-w-0">
                <p :id="`${titleId}-${row.value}`" class="text-sm font-semibold text-slate-900">{{ row.title }}</p>
                <p :id="`${titleId}-${row.value}-text`" class="mt-0.5 text-xs leading-relaxed text-slate-500">{{ row.text }}</p>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <span class="text-xs text-slate-500" aria-hidden="true">{{ stateLabel(row) }}</span>
                <button
                  type="button"
                  role="switch"
                  :aria-checked="row.optional ? choices[row.optional] : true"
                  :aria-labelledby="`${titleId}-${row.value}`"
                  :aria-describedby="`${titleId}-${row.value}-text`"
                  :disabled="!row.optional || saving"
                  class="relative inline-flex h-6 w-11 items-center rounded-full transition motion-reduce:transition-none"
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
              </div>
            </div>
            <details v-if="byCategory[row.value]?.length" class="group mt-2">
              <summary class="cursor-pointer text-xs font-semibold text-accent-400 hover:underline">
                Qué guarda ({{ byCategory[row.value]!.length }})
              </summary>
              <ul class="mt-1 space-y-1 text-xs text-slate-500">
                <li v-for="cookie in byCategory[row.value]" :key="cookie.id">
                  {{ cookie.purpose }} · <span class="whitespace-nowrap">{{ cookie.duration }}</span>
                </li>
              </ul>
            </details>
          </li>
        </ul>

        <div class="mt-4 grid grid-cols-2 gap-2">
          <button type="button" class="btn-secondary" :disabled="saving" @click="choose('RejectAll')">Rechazar todo</button>
          <button type="button" class="btn-secondary" :disabled="saving" @click="choose('AcceptAll')">Aceptar todo</button>
          <button type="button" class="btn-primary col-span-2" :disabled="saving" @click="choose('Custom')">Guardar preferencias</button>
        </div>
        <p class="mt-3 text-xs text-slate-500">
          Detalle de cada dato en la <RouterLink to="/cookies" class="font-semibold text-accent-400 hover:underline">política de cookies</RouterLink>.
        </p>
      </template>

      <p v-if="error" class="mt-3 text-sm text-danger" role="alert">{{ error }}</p>
    </section>
  </Transition>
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
