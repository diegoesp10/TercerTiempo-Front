import { watch, type WatchStopHandle } from 'vue';
import type { Pinia } from 'pinia';
import { OPTIONAL_CATEGORIES, useConsentStore, type OptionalCategory } from '@/stores/consent';

/**
 * Lo que solo puede funcionar con permiso: `enable` se ejecuta cuando la categoría queda permitida (al cargar, si ya lo
 * estaba, o en cuanto se acepta) y `disable` cuando se retira. Devuelve cómo dejar de vigilarla.
 */
export function whenAllowed(category: OptionalCategory, enable: () => void, disable?: () => void, pinia?: Pinia): WatchStopHandle {
  const consent = useConsentStore(pinia);
  return watch(
    () => consent.allows(category),
    (allowed, before) => {
      if (allowed) enable();
      else if (before) disable?.();
    },
    { immediate: true },
  );
}

/** Los <script> que esperan permiso: `<script type="text/plain" data-cookie-category="Analytics" src="…">`. */
export const BLOCKED_SCRIPT_SELECTOR = 'script[type="text/plain"][data-cookie-category]';

/**
 * Cambia un script bloqueado por uno que el navegador ejecuta, con sus mismos atributos (salvo el tipo, que pasa a ser
 * el que diga data-type o el normal). Devuelve si había alguno.
 */
export function activateBlockedScripts(category: OptionalCategory, root: ParentNode = document): boolean {
  const blocked = [...root.querySelectorAll<HTMLScriptElement>(BLOCKED_SCRIPT_SELECTOR)].filter((s) => s.dataset.cookieCategory === category);
  for (const script of blocked) {
    const live = document.createElement('script');
    for (const { name, value } of [...script.attributes]) {
      if (name !== 'type' && name !== 'data-type') live.setAttribute(name, value);
    }
    if (script.dataset.type) live.type = script.dataset.type;
    live.dataset.cookieActivated = 'true';
    if (!script.src) live.textContent = script.textContent;
    script.replaceWith(live);
  }
  return blocked.length > 0;
}

/**
 * Los scripts de terceros que pidan permiso (hoy no hay ninguno: la analítica es propia) se cargan solo cuando su
 * categoría está aceptada. Un script ya ejecutado no se puede descargar: si se retira el permiso después, se recarga la
 * página para que deje de funcionar.
 */
export function installConsentScripts(pinia?: Pinia, reload: () => void = () => window.location.reload()) {
  for (const category of OPTIONAL_CATEGORIES) {
    let activated = false;
    whenAllowed(
      category,
      () => {
        activated = activateBlockedScripts(category) || activated;
      },
      () => {
        if (activated) reload();
      },
      pinia,
    );
  }
}
