<script setup lang="ts">
import { computed } from 'vue';
import type { AttendanceCountsDto } from '@/types/trainings';

/**
 * El resumen de la asistencia a una sesión, sin nombres: cuántos jugadores le tocan, cuántos han contestado (doble
 * check), cuántos han confirmado que van (verificado), cuántos están lesionados y cuántos vienen a prueba. Es lo que ve
 * el jugador de sus compañeros; la lista con nombres es del cuerpo técnico y del club.
 */
const props = defineProps<{ counts: AttendanceCountsDto; finished?: boolean }>();

interface Tile {
  key: string;
  icon: string;
  tone: string;
  value: number;
  of: number | null;
  label: string;
  title: string;
}

const tiles = computed<Tile[]>(() => {
  const c = props.counts;
  // Contestan los que pueden entrenar: el lesionado no tiene que decir nada.
  const asked = Math.max(c.players - c.injured, 0);
  return [
    { key: 'players', icon: 'users', tone: 'text-slate-500', value: c.players, of: null, label: c.players === 1 ? 'Jugador' : 'Jugadores', title: 'Los de la plantilla a los que les toca esta sesión' },
    {
      key: 'answered', icon: 'check-double', tone: 'text-brand-500', value: c.answered, of: asked,
      label: props.finished ? 'Contestaron' : 'Han contestado',
      title: `${c.answered} de ${asked} han dicho desde la app si van o no`,
    },
    {
      key: 'confirmed', icon: 'user-check', tone: 'text-success', value: c.confirmed, of: null,
      label: props.finished ? 'Confirmaron' : 'Van',
      title: props.finished ? 'Habían confirmado ellos mismos que iban' : 'Han confirmado ellos mismos que van',
    },
    { key: 'injured', icon: 'user-injured', tone: 'text-danger', value: c.injured, of: null, label: c.injured === 1 ? 'Lesionado' : 'Lesionados', title: 'No entrenan: no tienen que contestar y no cuentan como faltas' },
    {
      key: 'trials', icon: 'user', tone: 'text-warning', value: c.trials, of: null, label: 'A prueba',
      title: props.finished ? 'Jugadores de prueba que vinieron' : 'Jugadores de prueba que vienen a esta sesión',
    },
  ];
});
</script>

<template>
  <!-- Dos columnas en un móvil (el total, a lo ancho), tres en una ventana media y las cinco en fila cuando caben. -->
  <div class="@container">
    <ul class="grid grid-cols-2 gap-2 @sm:grid-cols-3 @2xl:grid-cols-5" aria-label="Resumen de la asistencia">
      <li
        v-for="(t, i) in tiles"
        :key="t.key"
        class="flex min-w-0 flex-col gap-0.5 rounded-lg border border-line bg-surface px-2.5 py-2"
        :class="i === 0 ? 'col-span-2 @sm:col-span-1' : ''"
        :title="t.title"
        :data-test="`summary-${t.key}`"
      >
        <span class="flex items-center gap-1.5">
          <Icon :icon="t.icon" class="h-3.5 w-3.5 shrink-0" :class="t.tone" />
          <span class="font-figures text-lg font-bold leading-none tabular-nums text-slate-900">{{ t.value }}</span>
          <span v-if="t.of !== null" class="text-xs font-semibold tabular-nums text-slate-400">/ {{ t.of }}</span>
        </span>
        <span class="break-words text-xs leading-tight text-slate-500">{{ t.label }}</span>
      </li>
    </ul>
  </div>
</template>
