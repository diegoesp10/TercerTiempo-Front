<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ title: string; subtitle?: string }>();

// Lo que va pegado al título (la insignia de club verificado) se une a su última palabra: si el título parte línea, la
// insignia baja con ella y nunca se queda sola en otra.
const lastSpace = computed(() => props.title.trimEnd().lastIndexOf(' '));
const titleHead = computed(() => (lastSpace.value < 0 ? '' : props.title.slice(0, lastSpace.value + 1)));
const titleTail = computed(() => (lastSpace.value < 0 ? props.title.trimEnd() : props.title.slice(lastSpace.value + 1).trimEnd()));
</script>

<template>
  <div class="mb-8 flex flex-wrap items-end justify-between gap-4">
    <div class="min-w-0">
      <h1 class="break-words text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
        <template v-if="$slots['title-badge']">{{ titleHead }}<span class="whitespace-nowrap">{{ titleTail }}<span class="ml-2 inline-flex align-[-0.05em]"><slot name="title-badge" /></span></span></template>
        <template v-else>{{ title }}</template>
      </h1>
      <p v-if="subtitle" class="mt-1.5 max-w-2xl text-sm text-slate-500">{{ subtitle }}</p>
    </div>
    <div class="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:max-w-full">
      <slot name="actions" />
    </div>
  </div>
</template>
