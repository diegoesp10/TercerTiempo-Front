import { computed, ref, shallowRef, watch } from 'vue';
import { api } from '@/api';
import { useAuthStore } from '@/stores/auth';
import type { LicensingStatusDto } from '@/types/api';

/**
 * Si la cuenta puede usar sus herramientas propias (seguimiento y, el técnico, biblioteca, planificación y previas): por
 * la licencia de su club o por la individual. La petición va con caché de medio minuto y la comparten la banda de la
 * cabecera, el panel y estas páginas; cualquier pago o cambio de la licencia la renueva.
 */
export function useAccountLicense() {
  const auth = useAuthStore();
  const status = shallowRef<LicensingStatusDto | null>(null);
  const loaded = ref(false);

  async function load() {
    if (!auth.isAuthenticated) {
      status.value = null;
      loaded.value = true;
      return;
    }
    try {
      status.value = await api.licensing.status();
    } catch {
      // Sin estado se intenta igualmente: si falta la licencia, ya lo dirá la API.
      status.value = null;
    } finally {
      loaded.value = true;
    }
  }

  watch([() => auth.isAuthenticated, () => auth.isIndependent], () => void load(), { immediate: true });

  return {
    status,
    loaded,
    reload: load,
    accountLicensed: computed(() => status.value?.accountLicensed ?? false),
    /** Se sabe que no tiene ninguna licencia que le cubra (ni la de su club ni la individual). */
    locked: computed(() => status.value !== null && !status.value.accountLicensed),
    individual: computed(() => status.value?.individual ?? null),
  };
}
