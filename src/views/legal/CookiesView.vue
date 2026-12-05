<script setup lang="ts">
import { computed, onMounted } from 'vue';
import LegalPage from '@/components/legal/LegalPage.vue';
import PrivacyChoicesIcon from '@/components/privacy/PrivacyChoicesIcon.vue';
import { useConsentStore } from '@/stores/consent';
import type { CookieCategory, CookieStorage } from '@/types/api';
import { formatDate } from '@/utils/format';

/**
 * Política de cookies: el catálogo sale de la base de datos, así que siempre coincide con lo que la web guarda. Cada dato
 * se explica por lo que hace, sin su nombre técnico.
 */
const consent = useConsentStore();
onMounted(() => { if (!consent.policy) void consent.load(); });

const categoryLabels: Record<CookieCategory, string> = { Necessary: 'Necesarias', Preferences: 'Preferencias', Analytics: 'Analítica propia' };
const storageLabels: Record<CookieStorage, string> = {
  Cookie: 'Cookie',
  LocalStorage: 'Almacenamiento local',
  SessionStorage: 'Almacenamiento de sesión',
  ServiceWorker: 'Programa del navegador (service worker)',
  PushSubscription: 'Suscripción a notificaciones',
};
const categories: CookieCategory[] = ['Necessary', 'Preferences', 'Analytics'];
const cookiesOf = (category: CookieCategory) => (consent.policy?.cookies ?? []).filter((c) => c.category === category);

const state = computed(() => {
  if (!consent.saved || consent.needsBanner) return 'Todavía no has elegido (o la política ha cambiado, o ha pasado un año, desde tu última elección).';
  return consent.analyticsAllowed ? 'Has aceptado la analítica propia.' : 'Has rechazado la analítica propia: solo se usan las necesarias y tus preferencias.';
});
</script>

<template>
  <LegalPage
    title="Política de cookies"
    :subtitle="consent.policy ? `Versión ${consent.policy.version} · actualizada el ${formatDate(consent.policy.updatedAt)}` : 'Qué guarda Atilen en tu navegador y para qué.'"
  >
    <section>
      <h2>Qué guardamos y por qué</h2>
      <p>
        Atilen no utiliza cookies de publicidad ni de terceros. Lo que guarda está en el almacenamiento de tu navegador
        (tecnología equivalente a las cookies) y solo lo lee Atilen; la única cookie propiamente dicha es la necesaria
        que renueva tu sesión, que solo lee nuestro servidor (el código de la web no puede acceder a ella), solo viaja cuando
        se renueva o se cierra la sesión y cambia en cada renovación. Las <strong>necesarias</strong> y las de
        <strong>preferencias</strong> que tú eliges están exentas de consentimiento; la <strong>analítica propia</strong> solo
        se usa si la aceptas: cuenta páginas vistas, búsquedas y botones pulsados con un identificador anónimo, sin tu IP,
        y los datos se borran a los 13 meses.
      </p>
      <p class="mt-2">
        Para que la web se pueda instalar como una app y abrir una página propia cuando no hay conexión, el navegador deja
        instalado un pequeño programa de Atilen (un <em>service worker</em>) que solo guarda esa página. Si además
        activas las <strong>notificaciones</strong>, tu navegador guarda la suscripción a su servicio de notificaciones
        (Google, Mozilla, Apple o Microsoft, según el navegador) y Atilen guarda la misma suscripción unida a tu
        cuenta para mandarte tus avisos: es una preferencia tuya, se pide con el permiso del propio navegador y dura hasta
        que las desactivas o sales de tu cuenta.
      </p>
      <p class="mt-2">
        {{ state }}
        <button type="button" class="inline-flex items-center gap-1.5 font-semibold text-accent-400 hover:underline" @click="consent.openPreferences()">
          <PrivacyChoicesIcon />Preferencias de cookies
        </button>
      </p>
    </section>

    <section v-for="category in categories" :key="category">
      <h2>{{ categoryLabels[category] }}</h2>
      <div class="overflow-x-auto rounded-lg border border-line">
        <table class="min-w-full text-xs">
          <thead class="bg-surface-2 text-left uppercase tracking-wide text-slate-500">
            <!-- La finalidad, que es lo que se lee, se lleva la mitad de la tabla; tipo y duración parten en líneas. -->
            <tr><th class="px-3 py-2 sm:w-1/2">Finalidad</th><th class="px-3 py-2">Tipo</th><th class="px-3 py-2">Duración</th><th class="px-3 py-2">Responsable</th></tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="cookie in cookiesOf(category)" :key="cookie.id">
              <td data-label="Finalidad" class="px-3 py-2 text-slate-800">{{ cookie.purpose }}</td>
              <td data-label="Tipo" class="px-3 py-2">{{ storageLabels[cookie.storage] }}</td>
              <td data-label="Duración" class="px-3 py-2">{{ cookie.duration }}</td>
              <td data-label="Responsable" class="px-3 py-2 sm:whitespace-nowrap">{{ cookie.provider }}</td>
            </tr>
            <tr v-if="cookiesOf(category).length === 0"><td colspan="4" class="px-3 py-2 text-slate-400">Ninguna.</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section>
      <h2>Cómo retirar o cambiar el consentimiento</h2>
      <p>
        Desde «Preferencias de cookies» (el botón con el interruptor) en esta página o en el pie de cualquier página, en
        cualquier momento: cada categoría tiene su interruptor, y también puedes rechazar o aceptar todo de una vez. Si
        retiras la analítica, se borra su identificador de tu navegador y dejamos de medir al momento, sin recargar. Tu
        elección vale un año; pasado ese tiempo, o si cambia esta política, te volvemos a preguntar. Si tu navegador envía la
        señal de Control Global de Privacidad (GPC), la analítica sigue apagada mientras no la actives tú. Las notificaciones se desactivan en
        «Notificaciones» de tus ajustes (o de «Mi perfil», si eres jugador), quitando el permiso del sitio en el navegador o
        saliendo de tu cuenta. También puedes borrar el almacenamiento del sitio desde los ajustes de tu navegador; con él se
        va también el programa de la web. Más información en la <RouterLink to="/privacidad" class="text-accent-400 hover:underline">política de privacidad</RouterLink>.
      </p>
    </section>
  </LegalPage>
</template>
