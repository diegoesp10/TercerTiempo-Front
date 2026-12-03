<script setup lang="ts">
import { useId } from 'vue';

withDefaults(defineProps<{ size?: number; animated?: boolean }>(), { size: 36, animated: false });

// Ids propios en cada copia: el logotipo sale varias veces en la misma página y, con ids fijos, si la primera copia está
// oculta las demás pierden el degradado y el recorte.
const uid = useId();
const ids = { field: `${uid}-field`, gold: `${uid}-gold`, clip: `${uid}-clip`, ball: `${uid}-ball` };
const url = (id: string) => `url(#${id})`;
</script>

<template>
  <!-- Logotipo de Atilen: una A dorada cuyo travesaño es un balón, en el punto de saque de un campo azul. Es el mismo
       dibujo que public/favicon.svg (de ahí salen los PNG de public/icons con scripts/build-icons.mjs): si cambia uno,
       cambia el otro. Con `animated` es el indicador de carga: una órbita dorada gira alrededor y el balón rueda. -->
  <svg :width="size" :height="size" viewBox="0 0 64 64" aria-hidden="true" :class="{ 'at-animated': animated }">
    <defs>
      <linearGradient :id="ids.field" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#1d4fd8" />
        <stop offset="1" stop-color="#0a1f5c" />
      </linearGradient>
      <linearGradient :id="ids.gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f6e2a0" />
        <stop offset="0.5" stop-color="#d4a53a" />
        <stop offset="1" stop-color="#a6762a" />
      </linearGradient>
      <clipPath :id="ids.clip"><circle cx="32" cy="32" r="30" /></clipPath>
      <clipPath :id="ids.ball"><circle cx="32" cy="37" r="5.4" /></clipPath>
    </defs>
    <!-- Campo: línea de medio campo y círculo central, apenas insinuados -->
    <circle cx="32" cy="32" r="30" :fill="url(ids.field)" />
    <g :clip-path="url(ids.clip)" fill="none" stroke="#ffffff" stroke-opacity="0.16" stroke-width="1.2">
      <line x1="0" y1="37" x2="64" y2="37" />
      <circle cx="32" cy="37" r="13" />
    </g>
    <circle cx="32" cy="32" r="30" fill="none" :stroke="url(ids.gold)" stroke-width="2" />
    <!-- Cargando: la órbita (solo con `animated`) -->
    <template v-if="animated">
      <circle cx="32" cy="32" r="25.8" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="1.3" />
      <circle class="at-orbit" cx="32" cy="32" r="25.8" fill="none" :stroke="url(ids.gold)" stroke-width="2" stroke-linecap="round" stroke-dasharray="40 122.1" />
    </template>
    <!-- La A, sin travesaño -->
    <path :fill="url(ids.gold)" d="M16,47.5 L30.2,13 L33.8,13 L48,47.5 L40.3,47.5 L32,27.3 L23.7,47.5 Z" />
    <!-- El balón hace de travesaño -->
    <g class="at-ball">
      <circle cx="32" cy="37" r="5.4" fill="#ffffff" />
      <g :clip-path="url(ids.ball)">
        <path fill="none" stroke="#0a1f5c" stroke-width="0.45" d="M32,35.1 L32,31.6 M33.81,36.41 L37.14,35.33 M33.12,38.54 L35.17,41.37 M30.88,38.54 L28.83,41.37 M30.19,36.41 L26.86,35.33" />
        <path fill="#0a1f5c" d="M37.77,31.05 L37.04,33.28 L34.7,33.28 L33.97,31.05 L35.87,29.68 Z M39.44,40.65 L37.09,40.65 L36.37,38.42 L38.27,37.04 L40.16,38.42 Z M30.83,45.2 L30.1,42.97 L32,41.59 L33.9,42.97 L33.17,45.2 Z M23.84,38.42 L25.73,37.04 L27.63,38.42 L26.91,40.65 L24.56,40.65 Z M28.13,29.68 L30.03,31.05 L29.3,33.28 L26.96,33.28 L26.23,31.05 Z" />
      </g>
      <path fill="#0a1f5c" d="M32,35.1 L33.81,36.41 L33.12,38.54 L30.88,38.54 L30.19,36.41 Z" />
      <circle cx="32" cy="37" r="5.4" fill="none" stroke="#0a1f5c" stroke-width="1.3" />
    </g>
  </svg>
</template>

<style scoped>
.at-animated .at-orbit {
  transform-origin: 32px 32px;
  animation: at-spin 1.4s linear infinite;
}
.at-animated .at-ball {
  transform-origin: 32px 37px;
  animation: at-spin 2.8s linear infinite;
}
@keyframes at-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
