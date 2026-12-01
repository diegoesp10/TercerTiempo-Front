<script setup lang="ts">
import Badge from '@/components/ui/Badge.vue';
import { sheetOpenHint, sheetOpenLabel, sheetOpenShortLabel } from './sheetOpen';

// La marca del acta oficial que el árbitro aún no ha cerrado: en las listas, corta («Acta sin cerrar»); en la página del
// partido, entera. Desaparece sola en cuanto la API dice que el acta está cerrada.
withDefaults(defineProps<{ long?: boolean; title?: string }>(), { long: false });
</script>

<template>
  <Badge tone="amber" class="max-w-full" :class="long ? '' : 'whitespace-nowrap'" :title="title ?? sheetOpenHint">
    <Icon icon="hourglass-half" class="mr-1 h-2.5 w-2.5 shrink-0" aria-hidden="true" />
    <template v-if="long">{{ sheetOpenLabel }}</template>
    <template v-else>{{ sheetOpenShortLabel }}<span class="sr-only"> por el árbitro</span></template>
  </Badge>
</template>
