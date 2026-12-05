<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { fixtureName, ownKindLabel } from '@/components/attendance/ownMatch';
import type { MatchAttendanceDto } from '@/types/attendance';
import { formatDayHeading, localDayKey } from '@/utils/format';

// Los partidos en casa de la temporada en un calendario de mes: cada día con partido es un botón con un punto por partido
// (apuntado, sin apuntar, por jugar o con la taquilla abierta ahora). El día de hoy va recuadrado.
const props = defineProps<{ matches: MatchAttendanceDto[]; selectedId: string | null }>();
const emit = defineEmits<{ select: [matchId: string] }>();

const WEEKDAYS = [
  { short: 'L', long: 'lunes' },
  { short: 'M', long: 'martes' },
  { short: 'X', long: 'miércoles' },
  { short: 'J', long: 'jueves' },
  { short: 'V', long: 'viernes' },
  { short: 'S', long: 'sábado' },
  { short: 'D', long: 'domingo' },
];
const monthTitle = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });
const pad = (n: number) => String(n).padStart(2, '0');

type Month = { year: number; month: number };
const monthOf = (iso: string): Month => {
  const d = new Date(iso);
  return { year: d.getFullYear(), month: d.getMonth() };
};
const index = (m: Month) => m.year * 12 + m.month;
const fromIndex = (i: number): Month => ({ year: Math.floor(i / 12), month: i % 12 });

const now = new Date().toISOString();
const todayKey = localDayKey(now);

const byDay = computed(() => {
  const map = new Map<string, MatchAttendanceDto[]>();
  for (const m of [...props.matches].sort((a, b) => Date.parse(a.match.kickoffAt) - Date.parse(b.match.kickoffAt))) {
    const key = localDayKey(m.match.kickoffAt);
    map.set(key, [...(map.get(key) ?? []), m]);
  }
  return map;
});
const selected = computed(() => props.matches.find((m) => m.matchId === props.selectedId) ?? null);

const shown = ref<Month>(monthOf(selected.value?.match.kickoffAt ?? now));
watch(selected, (value) => {
  if (value) shown.value = monthOf(value.match.kickoffAt);
});

// Se puede ir del primer al último mes con partidos (y al de hoy).
const bounds = computed(() => {
  const months = [...props.matches.map((m) => index(monthOf(m.match.kickoffAt))), index(monthOf(now))];
  return { min: Math.min(...months), max: Math.max(...months) };
});
const move = (delta: number) => {
  const next = index(shown.value) + delta;
  if (next >= bounds.value.min && next <= bounds.value.max) shown.value = fromIndex(next);
};

// «Diciembre de 2026»: solo la primera en mayúscula (con `capitalize` saldría «Diciembre De 2026»).
const title = computed(() => {
  const text = monthTitle.format(new Date(shown.value.year, shown.value.month, 1));
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
});
const cells = computed(() => {
  const { year, month } = shown.value;
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const list: ({ day: number; key: string; matches: MatchAttendanceDto[] } | null)[] = Array.from({ length: offset }, () => null);
  for (let day = 1; day <= days; day++) {
    const key = `${year}-${pad(month + 1)}-${pad(day)}`;
    list.push({ day, key, matches: byDay.value.get(key) ?? [] });
  }
  return list;
});

type Kind = 'live' | 'done' | 'pending' | 'upcoming' | 'off';
const kindOf = (m: MatchAttendanceDto): Kind =>
  m.isOpen ? 'live' : m.recorded ? 'done' : m.match.status === 'Cancelled' || m.match.status === 'Postponed' ? 'off' : m.started ? 'pending' : 'upcoming';
// Cada estado con un color que no se confunda con otro (el azul es solo para la taquilla abierta ahora).
const dotClass: Record<Kind, string> = {
  live: 'bg-action animate-pulse',
  done: 'bg-success',
  pending: 'bg-warning',
  upcoming: 'bg-slate-400',
  off: 'bg-danger',
};
const anyOff = computed(() => props.matches.some((m) => kindOf(m) === 'off'));
const kindLabel: Record<Kind, string> = {
  live: 'taquilla abierta',
  done: 'apuntado',
  pending: 'sin apuntar',
  upcoming: 'por jugar',
  off: 'aplazado o cancelado',
};

// Un día con dos partidos (dos equipos del club en casa): cada toque pasa al siguiente.
function pick(matches: MatchAttendanceDto[]) {
  const current = matches.findIndex((m) => m.matchId === props.selectedId);
  emit('select', matches[(current + 1) % matches.length].matchId);
}

const dayLabel = (cell: { key: string; matches: MatchAttendanceDto[] }) =>
  `${formatDayHeading(cell.matches[0].match.kickoffAt)}${cell.key === todayKey ? ' (hoy)' : ''}: ${cell.matches
    .map((m) => `${fixtureName(m.match, m.own)}${m.own ? ` (${ownKindLabel(m.own.kind).toLocaleLowerCase('es')})` : ''}, ${kindLabel[kindOf(m)]}`)
    .join('; ')}`;
</script>

<template>
  <div>
    <div class="flex items-center justify-between gap-2">
      <button type="button" class="btn-ghost btn-sm px-2" :disabled="index(shown) <= bounds.min" aria-label="Mes anterior" @click="move(-1)">
        <Icon icon="chevron-left" class="h-3 w-3" />
      </button>
      <p class="min-w-0 truncate text-center text-sm font-semibold text-slate-900" aria-live="polite">{{ title }}</p>
      <button type="button" class="btn-ghost btn-sm px-2" :disabled="index(shown) >= bounds.max" aria-label="Mes siguiente" @click="move(1)">
        <Icon icon="chevron-right" class="h-3 w-3" />
      </button>
    </div>

    <ol class="mt-2 grid grid-cols-7 gap-0.5 text-center sm:gap-1">
      <li v-for="d in WEEKDAYS" :key="d.long" class="pb-1 text-2xs font-medium uppercase text-slate-500"><abbr :title="d.long" class="no-underline">{{ d.short }}</abbr></li>
      <li v-for="(cell, i) in cells" :key="cell?.key ?? `vacío-${i}`" class="aspect-square min-w-0">
        <button
          v-if="cell && cell.matches.length"
          type="button"
          class="flex h-full w-full flex-col items-center justify-center rounded-lg text-xs font-bold tabular-nums transition sm:text-sm"
          :class="[
            cell.matches.some((m) => m.matchId === selectedId) ? 'bg-action text-white shadow-glow' : 'bg-surface-2 text-slate-900 hover:bg-brand-500/15',
            cell.key === todayKey ? 'ring-2 ring-accent-400 ring-offset-1 ring-offset-surface' : '',
          ]"
          :aria-label="dayLabel(cell)"
          :aria-pressed="cell.matches.some((m) => m.matchId === selectedId)"
          @click="pick(cell.matches)"
        >
          {{ cell.day }}
          <span class="mt-0.5 flex gap-0.5" aria-hidden="true">
            <span
              v-for="m in cell.matches"
              :key="m.matchId"
              class="h-1.5 w-1.5 rounded-full"
              :class="m.matchId === selectedId || cell.matches.some((x) => x.matchId === selectedId) ? 'bg-white' : dotClass[kindOf(m)]"
            />
          </span>
        </button>
        <span
          v-else-if="cell"
          class="flex h-full w-full items-center justify-center rounded-lg text-xs tabular-nums sm:text-sm"
          :class="cell.key === todayKey ? 'font-bold text-slate-900 ring-2 ring-accent-400' : 'text-slate-400'"
        >{{ cell.day }}</span>
      </li>
    </ol>

    <ul class="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-2xs text-slate-500">
      <li class="inline-flex items-center gap-1"><span class="h-2 w-2 rounded-full bg-action" aria-hidden="true" />Abierta ahora</li>
      <li class="inline-flex items-center gap-1"><span class="h-2 w-2 rounded-full bg-success" aria-hidden="true" />Apuntada</li>
      <li class="inline-flex items-center gap-1"><span class="h-2 w-2 rounded-full bg-warning" aria-hidden="true" />Sin apuntar</li>
      <li class="inline-flex items-center gap-1"><span class="h-2 w-2 rounded-full bg-slate-400" aria-hidden="true" />Por jugar</li>
      <li v-if="anyOff" class="inline-flex items-center gap-1"><span class="h-2 w-2 rounded-full bg-danger" aria-hidden="true" />Aplazado o cancelado</li>
      <li class="inline-flex items-center gap-1"><span class="h-2 w-2 rounded-full ring-2 ring-accent-400" aria-hidden="true" />Hoy</li>
    </ul>
  </div>
</template>
