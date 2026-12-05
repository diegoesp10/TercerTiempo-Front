<script setup lang="ts">
/**
 * El interruptor de las opciones de privacidad: una píldora con un visto a la izquierda y una equis sobre el color de
 * acción a la derecha, el símbolo que se usa en los pies de página para «elige qué aceptas». Decorativo: el texto del
 * enlace o botón que lo lleva ya dice lo que hace.
 */
</script>

<template>
  <svg viewBox="0 0 30 14" class="h-3.5 w-7.5 shrink-0 text-action" aria-hidden="true" focusable="false">
    <rect x="0.75" y="0.75" width="28.5" height="12.5" rx="6.25" class="fill-surface" stroke="currentColor" stroke-width="1.5" />
    <path d="M17.5 0.75H22.75a6.25 6.25 0 0 1 0 12.5H13.5Z" fill="currentColor" />
    <path d="M5.6 7.2 7.7 9.3 11.2 4.9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M19.6 4.6 23.9 9.4M23.9 4.6 19.6 9.4" fill="none" class="stroke-white" stroke-width="1.6" stroke-linecap="round" />
  </svg>
</template>
