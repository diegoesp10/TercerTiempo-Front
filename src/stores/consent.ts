import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { useEventListener } from '@vueuse/core';
import { api } from '@/api';
import type { ConsentAction, CookieCategory, CookiePolicyDto } from '@/types/api';

const CONSENT_KEY = 'tt.consent';
// Datos de analítica: se crean solo al aceptarla y se borran al retirarla.
export const ANALYTICS_VISITOR_KEY = 'tt.aid';
export const ANALYTICS_SESSION_KEY = 'tt.sid';
/** Una elección vale un año: pasado ese tiempo se vuelve a preguntar, igual que si cambia la política. */
export const CONSENT_MAX_AGE_DAYS = 365;

/** Las categorías que se pueden activar o desactivar; el resto (necesarias y preferencias) va siempre. */
export type OptionalCategory = Extract<CookieCategory, 'Analytics'>;
export const OPTIONAL_CATEGORIES: readonly OptionalCategory[] = ['Analytics'];

interface SavedConsent {
  visitorId: string;
  version: string;
  analytics: boolean;
  at: string;
}

function read(): SavedConsent | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    return raw ? (JSON.parse(raw) as SavedConsent) : null;
  } catch {
    return null;
  }
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = Math.floor(Math.random() * 16);
      return (c === 'x' ? r : (r % 4) + 8).toString(16);
    });
}

function expired(saved: SavedConsent): boolean {
  const at = Date.parse(saved.at);
  return !Number.isFinite(at) || Date.now() - at > CONSENT_MAX_AGE_DAYS * 86_400_000;
}

/** El navegador pide que no se rastree (Global Privacy Control): se avisa en el panel y lo opcional sigue apagado. */
export function globalPrivacyControl(): boolean {
  return typeof navigator !== 'undefined' && (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

/**
 * Elección de cookies del visitante. Las necesarias y las de preferencias van siempre (están exentas); la analítica
 * propia solo si se acepta con la versión vigente de la política y hace menos de un año. Si la política cambia o la
 * elección caduca, se vuelve a preguntar. El panel de preferencias se abre desde el aviso o desde el pie de página.
 */
export const useConsentStore = defineStore('consent', () => {
  const saved = ref<SavedConsent | null>(read());
  const policy = ref<CookiePolicyDto | null>(null);
  const preferencesOpen = ref(false);

  const valid = computed(() => !!policy.value && !!saved.value && saved.value.version === policy.value.version && !expired(saved.value));
  const needsBanner = computed(() => !!policy.value && !valid.value);
  const analyticsAllowed = computed(() => valid.value && !!saved.value?.analytics);
  const consentId = computed(() => saved.value?.visitorId ?? null);
  /** El aviso flota abajo: el pie y lo que flota (la subida de vídeo) le dejan sitio. Las preferencias son una ventana. */
  const bannerVisible = computed(() => needsBanner.value && !preferencesOpen.value);

  /** Si una categoría se puede usar ahora: las exentas siempre; las opcionales, con permiso vigente. */
  function allows(category: CookieCategory): boolean {
    return category === 'Analytics' ? analyticsAllowed.value : true;
  }

  // Lo que se elige en otra pestaña vale también en esta (y la analítica se para o arranca sin recargar).
  useEventListener(typeof window === 'undefined' ? undefined : window, 'storage', (event: StorageEvent) => {
    if (event.key === CONSENT_KEY || event.key === null) saved.value = read();
  });

  async function load() {
    try {
      policy.value = await api.privacy.cookies();
    } catch {
      /* sin respuesta: no se pregunta ni se mide nada */
    }
  }

  function openPreferences() {
    preferencesOpen.value = true;
    if (!policy.value) void load();
  }

  function closePreferences() {
    preferencesOpen.value = false;
  }

  async function choose(action: ConsentAction, analytics = false) {
    const visitorId = saved.value?.visitorId ?? newId();
    const result = await api.privacy.consent(visitorId, action, action === 'AcceptAll' ? true : action === 'RejectAll' ? false : analytics);
    saved.value = { visitorId, version: result.policyVersion, analytics: result.analytics, at: result.createdAt };
    try {
      localStorage.setItem(CONSENT_KEY, JSON.stringify(saved.value));
      if (!result.analytics) {
        localStorage.removeItem(ANALYTICS_VISITOR_KEY);
        sessionStorage.removeItem(ANALYTICS_SESSION_KEY);
      }
    } catch {
      /* sin almacenamiento: la elección vale para esta visita */
    }
    preferencesOpen.value = false;
  }

  return {
    saved,
    policy,
    preferencesOpen,
    needsBanner,
    analyticsAllowed,
    consentId,
    bannerVisible,
    allows,
    load,
    openPreferences,
    closePreferences,
    choose,
  };
});
