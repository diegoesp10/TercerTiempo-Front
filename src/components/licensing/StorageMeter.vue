<script setup lang="ts">
import { computed } from 'vue';
import type { ClubStorageDto } from '@/types/api';
import { formatStorage } from '@/utils/format';
import { storageLevel } from './plans';

/**
 * Barra del espacio de vídeo del club: lo que ocupan los vídeos de todos sus equipos (con lo que reservan las subidas en
 * curso) contra lo que incluye la licencia más las ampliaciones. Ámbar a partir del 80 % (cuando la API avisa al club en la
 * campanita), rojo cuando ya no cabe nada.
 */
const props = withDefaults(defineProps<{ storage: ClubStorageDto; size?: 'sm' | 'md' }>(), { size: 'md' });

const percent = computed(() => (props.storage.limitBytes > 0 ? Math.min(100, (props.storage.usedBytes / props.storage.limitBytes) * 100) : 100));
const level = computed(() => (props.storage.full || percent.value >= 100 ? 'full' : storageLevel(props.storage) > 0 ? 'high' : 'ok'));
const width = computed(() => `${props.storage.usedBytes > 0 ? Math.max(percent.value, 2) : 0}%`);
</script>

<template>
  <div>
    <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5" :class="size === 'sm' ? 'text-xs' : 'text-sm'">
      <span class="text-slate-600">
        <strong class="font-figures text-slate-900">{{ formatStorage(storage.usedBytes) }}</strong> de {{ formatStorage(storage.limitBytes) }}
      </span>
      <span :class="level === 'full' ? 'font-semibold text-danger' : level === 'high' ? 'font-semibold text-warning' : 'text-slate-500'">
        {{ storage.full ? 'Sin espacio libre' : `${formatStorage(storage.freeBytes)} libres` }}
      </span>
    </div>
    <div
      class="mt-1.5 overflow-hidden rounded-full bg-surface-3"
      :class="size === 'sm' ? 'h-1.5' : 'h-2'"
      role="meter"
      :aria-valuenow="Math.round(percent)"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-label="`Espacio de vídeo ocupado: ${formatStorage(storage.usedBytes)} de ${formatStorage(storage.limitBytes)}`"
    >
      <div
        class="h-full rounded-full transition-[width]"
        :class="level === 'full' ? 'bg-danger' : level === 'high' ? 'bg-warning' : 'bg-brand-500'"
        :style="{ width }"
      />
    </div>
  </div>
</template>
