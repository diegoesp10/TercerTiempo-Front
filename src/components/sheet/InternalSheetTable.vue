<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue';
import CardMarks from '@/components/sheet/CardMarks.vue';
import StarterMark from '@/components/sheet/StarterMark.vue';
import { sheetStatColumns, videoActionsTitle, type SheetLineSortKey } from '@/components/sheet/internalSheet';
import PlayerName from '@/components/players/PlayerName.vue';
import CardIcon from '@/components/ui/CardIcon.vue';
import FitBox from '@/components/ui/FitBox.vue';
import RatingBadge from '@/components/ui/RatingBadge.vue';
import SearchSelect, { type SelectOption } from '@/components/ui/SearchSelect.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import { useLazyMount } from '@/composables/useLazyMount';
import { groupByPosition } from '@/composables/usePositionGrouping';
import type { PerformanceDto } from '@/types/api';
import { positionShortLabels } from '@/utils/format';

const PlayerNoteModal = defineAsyncComponent(() => import('@/components/sheet/PlayerNoteModal.vue'));

/**
 * El acta interna de un equipo en un partido, en solo lectura y con todas las columnas del editor del cuerpo técnico, para
 * la página del partido: la ven sus jugadores, el administrador y quien tiene el pase del acta. Solo salen las líneas del
 * acta y el dorsal es el del acta oficial. Las notas del técnico, solo si llegan (la API se las quita a quien no puede
 * leerlas): entonces hay columna «Notas» y cada una se lee en una ventana. El orden lo lleva quien la usa, para que las
 * dos actas del partido se ordenen juntas.
 */
const props = defineProps<{
  lines: PerformanceDto[];
  sortKey: SheetLineSortKey;
  sortDesc: boolean;
  /** Porteros, defensas, centrocampistas y delanteros por separado. */
  grouped: boolean;
  /** La línea de quien mira, si es jugador de la plantilla: va resaltada. */
  ownLineId?: string | null;
  /** «Jornada 7 · vs Nalón CF», para la ventana de la nota. */
  noteContext?: string;
}>();
const emit = defineEmits<{ sort: [key: SheetLineSortKey] }>();

const state = (key: SheetLineSortKey) => ({ active: props.sortKey === key, desc: props.sortDesc });
const groups = computed(() => groupByPosition(props.lines, (line) => line.position, props.grouped));

const hasNote = (line: PerformanceDto) => !!line.notes?.trim();
const withNotes = computed(() => props.lines.some(hasNote));
const columnCount = computed(() => sheetStatColumns.length + 7 + (withNotes.value ? 1 : 0));
const noteLine = ref<PerformanceDto | null>(null);
const noteMounted = useLazyMount(() => noteLine.value !== null);

const dorsalTitle = (line: PerformanceDto) =>
  line.matchShirtNumber !== null ? `Dorsal ${line.matchShirtNumber} en el acta oficial` : 'Sin dorsal: no sale en el acta oficial o aún no está';
const rowClass = (line: PerformanceDto) =>
  line.squadPlayerId === props.ownLineId ? 'bg-brand-500/10' : line.started ? '' : 'bg-slate-500/[0.06]';
const starterEdge = (line: PerformanceDto) => (line.started ? 'shadow-[inset_3px_0_0_var(--color-starter-solid)]' : '');

// La fila de cada jugador cabe siempre en el ancho (FitBox mide de verdad): primero la tabla con aire, luego apretada
// (tight) y, si ni así, una ficha por jugador con sus datos en rejilla (stacked). Como en el editor del acta. FitBox da por
// buena una forma que se pasa como mucho un píxel (redondeos de subpíxel) y el navegador saca la barra de desplazamiento
// por mucho menos: con la tabla, la caja recorta ese píxel; con las fichas, que no se miden, se puede desplazar por si
// algo no cupiera.
const fitSteps = [[], ['tight'], ['stacked']] as const;
const thCell = 'px-1 py-2 text-center uppercase tracking-wide group-data-[tight]/sheet:px-0.5 group-data-[tight]/sheet:text-2xs group-data-[tight]/sheet:tracking-normal';
const tdCell = 'px-1 py-2 text-center group-data-[tight]/sheet:px-0.5';

// En fichas no hay cabeceras que pulsar: se elige la columna en un desplegable.
const sortOptions: SelectOption[] = [
  { value: 'lineup', label: 'Orden del acta' },
  { value: 'dorsal', label: 'Dorsal' },
  { value: 'player', label: 'Jugador' },
  { value: 'started', label: 'Titular' },
  { value: 'minutes', label: 'Minutos' },
  ...sheetStatColumns.map((column) => ({ value: column.key, label: column.title })),
  { value: 'yellowCards', label: 'Tarjetas amarillas' },
  { value: 'redCard', label: 'Tarjeta roja' },
  { value: 'rating', label: 'Nota' },
];
const sortDirection = computed(() => {
  if (props.sortKey === 'lineup') return props.sortDesc ? 'Al revés que en el acta' : 'Como en el acta: titulares primero';
  if (props.sortKey === 'player') return props.sortDesc ? 'De la Z a la A' : 'De la A a la Z';
  return props.sortDesc ? 'De mayor a menor' : 'De menor a mayor';
});
const cardFields = [{ key: 'minutesPlayed', label: 'Min', title: 'Minutos' } as const, ...sheetStatColumns];
</script>

<template>
  <div>
    <FitBox :steps="fitSteps" class="group/sheet overflow-x-hidden data-[stacked]:overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-sm">
      <table class="min-w-full text-sm group-data-[stacked]/sheet:hidden group-data-[tight]/sheet:text-xs">
        <thead class="bg-slate-50 text-xs text-slate-500">
          <tr>
            <SortHeader :class="thCell" label="Dorsal" title="Dorsal del acta oficial del partido" v-bind="state('dorsal')" @sort="emit('sort', 'dorsal')" />
            <SortHeader class="px-2 py-2 text-left group-data-[tight]/sheet:px-1" label="Jugador" v-bind="state('player')" @sort="emit('sort', 'player')" />
            <SortHeader :class="thCell" label="Tit" title="Titular" v-bind="state('started')" @sort="emit('sort', 'started')" />
            <SortHeader :class="thCell" label="Min" title="Minutos" v-bind="state('minutes')" @sort="emit('sort', 'minutes')" />
            <SortHeader
              v-for="column in sheetStatColumns"
              :key="column.key"
              :class="thCell"
              :label="column.label"
              :title="column.title"
              v-bind="state(column.key)"
              @sort="emit('sort', column.key)"
            />
            <SortHeader :class="thCell" label="TA" title="Tarjetas amarillas" v-bind="state('yellowCards')" @sort="emit('sort', 'yellowCards')" />
            <SortHeader :class="thCell" label="TR" title="Tarjeta roja" v-bind="state('redCard')" @sort="emit('sort', 'redCard')" />
            <SortHeader :class="thCell" label="Nota" title="Nota calculada con los datos del acta" v-bind="state('rating')" @sort="emit('sort', 'rating')" />
            <th v-if="withNotes" :class="thCell.replace('text-center', 'text-left')" title="Notas del técnico sobre su partido">Notas</th>
          </tr>
        </thead>
        <tbody v-for="group in groups" :key="group.key" class="divide-y divide-slate-100">
          <tr v-if="group.label">
            <td :colspan="columnCount" class="bg-surface-2 px-3 py-1.5 font-display text-2xs font-semibold uppercase tracking-[0.14em] text-slate-500">
              {{ group.label }} · {{ group.rows.length }}
            </td>
          </tr>
          <tr v-for="line in group.rows" :key="line.id" :class="rowClass(line)">
            <td :class="[tdCell, starterEdge(line)]" class="tabular-nums" :title="dorsalTitle(line)">
              <span :class="line.matchShirtNumber !== null ? 'font-semibold text-slate-700' : 'text-slate-400'">{{ line.matchShirtNumber ?? '—' }}</span>
            </td>
            <td class="min-w-[10rem] px-2 py-2 group-data-[tight]/sheet:min-w-[8rem] group-data-[tight]/sheet:px-1">
              <PlayerName :name="line.playerName" :photo-url="line.playerPhotoUrl" class="font-medium text-slate-800" />
              <span v-if="line.position" class="ml-1 text-xs text-slate-400">{{ positionShortLabels[line.position] }}</span>
            </td>
            <td :class="tdCell"><StarterMark :started="line.started" /></td>
            <td :class="tdCell" class="tabular-nums">{{ line.minutesPlayed }}</td>
            <td v-for="column in sheetStatColumns" :key="column.key" :class="tdCell" class="tabular-nums">{{ line[column.key] ?? 0 }}</td>
            <td :class="tdCell"><CardMarks :yellow-cards="line.yellowCards" :red-card="false" /></td>
            <td :class="tdCell"><CardIcon v-if="line.redCard" kind="red" /></td>
            <td :class="tdCell" class="whitespace-nowrap">
              <RatingBadge :rating="line.rating" size="sm" />
              <Icon v-if="line.actionsFromVideo" icon="video" class="ml-1 text-2xs text-warning" :title="videoActionsTitle" />
            </td>
            <td v-if="withNotes" class="px-2 py-2 group-data-[tight]/sheet:px-1">
              <button
                v-if="hasNote(line)"
                type="button"
                class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-accent-400/60 bg-accent-500/10 px-2 py-1 text-left text-xs text-slate-800 hover:bg-accent-500/20 group-data-[tight]/sheet:px-1.5"
                :title="line.notes ?? ''"
                :aria-label="`Leer la nota de ${line.playerName}`"
                @click="noteLine = line"
              >
                <Icon icon="comment-dots" class="shrink-0 text-[12px] text-accent-400" />
                <span class="group-data-[tight]/sheet:sr-only">Leer la nota</span>
              </button>
            </td>
          </tr>
        </tbody>
      </table>

      <!-- Si ni apretada cabe la tabla: una ficha por jugador, con sus datos en rejilla, que se recoloca a cualquier ancho. -->
      <div class="hidden group-data-[stacked]/sheet:block">
        <div class="flex items-center gap-2 border-b border-slate-100 px-3 py-2">
          <span class="shrink-0 text-xs text-slate-500">Ordenar por</span>
          <SearchSelect
            class="min-w-0 flex-1"
            size="sm"
            nowrap
            :searchable="false"
            :model-value="sortKey"
            :options="sortOptions"
            aria-label="Columna por la que se ordena el acta"
            @update:model-value="(key) => { if (key !== sortKey) emit('sort', key as SheetLineSortKey); }"
          />
          <button
            type="button"
            class="btn-ghost shrink-0 px-2 py-1"
            :title="`${sortDirection}: pulsa para darle la vuelta`"
            :aria-label="`${sortDirection}: darle la vuelta al orden`"
            @click="emit('sort', sortKey)"
          >
            <Icon :icon="sortDesc ? 'arrow-down-wide-short' : 'arrow-up-short-wide'" class="h-3.5 w-3.5" />
          </button>
        </div>
        <template v-for="group in groups" :key="group.key">
          <p v-if="group.label" class="bg-surface-2 px-3 py-1.5 font-display text-2xs font-semibold uppercase tracking-[0.14em] text-slate-500">
            {{ group.label }} · {{ group.rows.length }}
          </p>
          <div
            v-for="line in group.rows"
            :key="line.id"
            class="border-t border-slate-100 px-3 py-2.5 first:border-t-0"
            :class="[rowClass(line), starterEdge(line)]"
          >
            <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span class="shrink-0 text-xs tabular-nums" :class="line.matchShirtNumber !== null ? 'font-semibold text-slate-700' : 'text-slate-400'" :title="dorsalTitle(line)">
                {{ line.matchShirtNumber !== null ? `#${line.matchShirtNumber}` : '#—' }}
              </span>
              <PlayerName :name="line.playerName" :photo-url="line.playerPhotoUrl" class="font-medium text-slate-800" />
              <span v-if="line.position" class="text-xs text-slate-400">{{ positionShortLabels[line.position] }}</span>
              <span class="ml-auto inline-flex shrink-0 items-center gap-1">
                <RatingBadge :rating="line.rating" size="sm" />
                <Icon v-if="line.actionsFromVideo" icon="video" class="text-2xs text-warning" :title="videoActionsTitle" />
              </span>
            </div>
            <dl class="mt-2 grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-1.5">
              <div class="flex flex-col items-center gap-1 text-2xs text-slate-500" title="Titular">
                <dt>Tit</dt>
                <dd><StarterMark :started="line.started" /></dd>
              </div>
              <div v-for="field in cardFields" :key="field.key" class="flex min-w-0 flex-col items-center gap-0.5 text-2xs text-slate-500" :title="field.title">
                <dt>{{ field.label }}</dt>
                <dd class="text-sm tabular-nums text-slate-800">{{ line[field.key] ?? 0 }}</dd>
              </div>
              <div class="flex min-w-0 flex-col items-center gap-0.5 text-2xs text-slate-500" title="Tarjetas amarillas">
                <dt>TA</dt>
                <dd><CardMarks v-if="line.yellowCards > 0" :yellow-cards="line.yellowCards" :red-card="false" /><span v-else class="text-sm text-slate-400">—</span></dd>
              </div>
              <div class="flex flex-col items-center gap-1 text-2xs text-slate-500" title="Tarjeta roja">
                <dt>TR</dt>
                <dd><CardIcon v-if="line.redCard" kind="red" /><span v-else class="text-sm text-slate-400">—</span></dd>
              </div>
            </dl>
            <button
              v-if="hasNote(line)"
              type="button"
              class="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-accent-400/60 bg-accent-500/10 px-2 py-1 text-left text-xs font-medium text-slate-800 hover:bg-accent-500/20"
              :title="line.notes ?? ''"
              :aria-label="`Leer la nota de ${line.playerName}`"
              @click="noteLine = line"
            >
              <Icon icon="comment-dots" class="shrink-0 text-[12px] text-accent-400" />Leer la nota
            </button>
          </div>
        </template>
      </div>
    </FitBox>

    <PlayerNoteModal
      v-if="noteMounted"
      :open="noteLine !== null"
      :player-name="noteLine?.playerName ?? ''"
      :photo-url="noteLine?.playerPhotoUrl"
      :context="noteContext"
      :note="noteLine?.notes ?? null"
      readonly
      @close="noteLine = null"
    />
  </div>
</template>
