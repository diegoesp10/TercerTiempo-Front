<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import Alert from '@/components/ui/Alert.vue';
import Modal from '@/components/ui/Modal.vue';
import { centsToEuros, eurosToCents } from '@/components/passes/passes';
import type { TicketTypeInput } from '@/types/attendance';
import { formatMoney } from '@/utils/format';

// Los tipos de entrada de una taquilla y su precio: al iniciar la recaudación, al prepararla antes del partido o, con
// ella abierta, para añadir uno o cambiar un precio. Las personas sin entrada (socios, invitados...) siempre tienen su
// botón: no son un tipo de entrada.
const MAX_TICKET_TYPES = 10;

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    confirmLabel: string;
    initial: { id: string | null; name: string; priceCents: number }[];
    /** Tipos con personas apuntadas: no se pueden quitar (se corrige a mano al cerrar la taquilla). */
    lockedIds?: string[];
    intro?: string | null;
    currency?: string;
    busy?: boolean;
    error?: string | null;
  }>(),
  { lockedIds: () => [], intro: null, currency: 'EUR', busy: false, error: null },
);
const emit = defineEmits<{ close: []; confirm: [tickets: TicketTypeInput[]] }>();

interface Line { key: number; id: string | null; name: string; price: string }
let nextKey = 0;
const lines = reactive<Line[]>([]);
const formError = ref<string | null>(null);

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    formError.value = null;
    lines.splice(0, lines.length, ...props.initial.map((t) => ({ key: nextKey++, id: t.id, name: t.name, price: centsToEuros(t.priceCents) })));
    if (lines.length === 0) lines.push({ key: nextKey++, id: null, name: 'General', price: '' });
  },
  { immediate: true },
);

const locked = (line: Line) => line.id !== null && props.lockedIds.includes(line.id);
const invalid = (line: Line) => ({
  name: line.name.trim().length > 60 || (!line.name.trim() && line.price.trim() !== ''),
  price: eurosToCents(line.price) === null,
});

function addLine() {
  if (lines.length < MAX_TICKET_TYPES) lines.push({ key: nextKey++, id: null, name: '', price: '' });
}

function confirm() {
  // Una línea en blanco no cuenta; con precio y sin nombre, se pide el nombre.
  const filled = lines.filter((l) => l.name.trim() || l.price.trim() || l.id !== null);
  const tickets: TicketTypeInput[] = [];
  for (const line of filled) {
    const problems = invalid(line);
    if (!line.name.trim() || problems.name) return void (formError.value = 'Cada tipo de entrada necesita un nombre (60 letras como mucho).');
    if (problems.price) return void (formError.value = `El precio de «${line.name.trim()}» no es válido: en euros, con hasta dos decimales y 1.000 € como mucho.`);
    tickets.push({ id: line.id, name: line.name.trim(), priceCents: eurosToCents(line.price) ?? 0 });
  }
  const names = tickets.map((t) => t.name.toLocaleLowerCase('es'));
  if (new Set(names).size !== names.length) return void (formError.value = 'Hay dos tipos de entrada con el mismo nombre: cámbiale el nombre a uno.');
  formError.value = null;
  emit('confirm', tickets);
}
</script>

<template>
  <Modal :open="open" :title="title" size="md" @close="emit('close')">
    <form id="ticket-types-form" class="space-y-4" novalidate @submit.prevent="confirm">
      <p v-if="intro" class="text-sm text-slate-600">{{ intro }}</p>
      <Alert v-if="formError || error" kind="error">{{ formError ?? error }}</Alert>

      <ul class="space-y-2">
        <li v-for="(line, index) in lines" :key="line.key" class="@container rounded-lg border border-line p-3">
          <div class="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 @sm:grid-cols-[minmax(0,1fr)_7rem_auto]">
            <label class="col-span-2 min-w-0 @sm:col-span-1">
              <span class="label">Tipo de entrada</span>
              <input v-model="line.name" type="text" maxlength="60" class="input w-full" :aria-invalid="invalid(line).name" placeholder="General, socios, niños..." />
            </label>
            <label class="min-w-0">
              <span class="label">Precio (€)</span>
              <input v-model="line.price" type="text" inputmode="decimal" class="input w-full tabular-nums" :aria-invalid="invalid(line).price" placeholder="0" />
            </label>
            <button
              type="button"
              class="btn-ghost-danger btn-sm mb-1"
              :disabled="locked(line)"
              :title="locked(line) ? 'Ya tiene personas apuntadas: no se puede quitar' : undefined"
              :aria-label="`Quitar ${line.name || `la línea ${index + 1}`}`"
              @click="lines.splice(index, 1)"
            >
              <Icon icon="trash" class="h-3 w-3" />
            </button>
          </div>
          <p v-if="locked(line)" class="mt-1 text-xs text-slate-500">Ya tiene personas apuntadas: se le puede cambiar el nombre o el precio, pero no quitar.</p>
        </li>
      </ul>
      <button v-if="lines.length < MAX_TICKET_TYPES" type="button" class="btn-ghost btn-sm" @click="addLine">
        <Icon icon="plus" class="mr-1.5 h-3 w-3" />Añadir tipo de entrada
      </button>
      <p class="text-xs text-slate-500">
        Las personas sin entrada (socios, invitados, niños que no pagan...) tienen siempre su propio botón. Una entrada gratis
        también puede ser un tipo, a {{ formatMoney(0, currency) }}.
      </p>
    </form>

    <template #footer>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <button type="button" class="btn-ghost" :disabled="busy" @click="emit('close')">Cancelar</button>
        <button type="submit" form="ticket-types-form" class="btn-primary" v-busy="busy" :disabled="busy">{{ confirmLabel }}</button>
      </div>
    </template>
  </Modal>
</template>
