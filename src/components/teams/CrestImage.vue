<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { apiBaseUrl } from '@/api/http';

/**
 * Escudo entero, sin recortar ni fondo: no es una foto cuadrada, así que no va en un círculo como `TeamCrest` (que lo
 * pinta sobre una insignia redonda). Cabe en una caja cuadrada del lado pedido y se ve igual en los dos temas. Si la
 * imagen falla, lo que se pase en el hueco (o nada). Va junto a algo que ya dice de quién es, así que sin texto
 * alternativo salvo que se pida.
 */
const props = withDefaults(defineProps<{ src: string; size?: 20 | 24; alt?: string }>(), { size: 24, alt: '' });

const failed = ref(false);
watch(() => props.src, () => { failed.value = false; });

const url = computed(() => (failed.value ? null : props.src.startsWith('/') ? `${apiBaseUrl}${props.src}` : props.src));

// Las miniaturas de la API (64, 128 y 192 px), como en TeamCrest: el navegador elige la que pide la pantalla.
const THUMBNAILS = [64, 128, 192];
const fromApi = computed(() => url.value !== null && props.src.startsWith('/api/teams/'));
const thumbnail = (width: number) => `${url.value}${url.value!.includes('?') ? '&' : '?'}size=${width}`;
const srcset = computed(() => (fromApi.value ? THUMBNAILS.map((w) => `${thumbnail(w)} ${w}w`).join(', ') : undefined));
const imgSrc = computed(() => (fromApi.value ? thumbnail(64) : url.value));

const boxClasses: Record<NonNullable<typeof props.size>, string> = { 20: 'h-5 w-5', 24: 'h-6 w-6' };
</script>

<template>
  <span v-if="url || $slots.default" class="inline-flex shrink-0 items-center justify-center" :class="boxClasses[size]">
    <img
      v-if="url"
      :src="imgSrc ?? undefined"
      :srcset="srcset"
      :sizes="srcset ? `${size}px` : undefined"
      :alt="alt"
      class="h-full w-full object-contain"
      decoding="async"
      @error="failed = true"
    />
    <slot v-else />
  </span>
</template>
