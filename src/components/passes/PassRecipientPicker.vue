<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import { popoverZIndex } from '@/composables/useModalStack';
import type { PassRecipientDto } from '@/types/api';
import { highlightParts } from '@/utils/highlight';
import { recipientKindIcon } from '@/components/passes/passes';

/**
 * A qué cuenta mandar un pase. Mientras se escribe (desde 2 letras) se le pregunta al servidor, que solo da las cuentas
 * que quien manda el pase ya puede ver: los clubes y los técnicos con perfil, los jugadores de sus plantillas y quien ya
 * trató con él. Sin fotos ni correos. Lo escrito no va a las estadísticas de búsquedas ni de clics: son nombres de personas.
 * El desplegable flota sobre la página (va en el body) y se abre hacia arriba si abajo no cabe.
 */
const props = defineProps<{
  squadId: string;
  modelValue: PassRecipientDto | null;
  disabled?: boolean;
  id?: string;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: PassRecipientDto | null] }>();

const MIN_LETTERS = 2;
const DELAY_MS = 250;

const listId = useId();
const root = ref<HTMLElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const query = ref('');
const open = ref(false);
const highlighted = ref(0);
const results = ref<PassRecipientDto[]>([]);
const searching = ref(false);
const failed = ref<string | null>(null);
// Lo que se buscó en la última respuesta: es lo que se resalta en la lista.
const answered = ref('');

const fold = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const letters = computed(() => fold(query.value).replace(/[^\p{L}\p{N}]/gu, '').length);
const terms = computed(() => fold(answered.value).split(/[^\p{L}\p{N}]+/u).filter(Boolean));
const showPanel = computed(() => open.value && letters.value > 0);

let timer: ReturnType<typeof setTimeout> | undefined;
// Cada búsqueda lleva su número: una respuesta que llega tarde (ya se ha escrito otra cosa) no pisa la lista.
let asked = 0;

function reset() {
  clearTimeout(timer);
  asked++;
  results.value = [];
  answered.value = '';
  searching.value = false;
  failed.value = null;
}

// Mientras llega la respuesta se queda a la vista la lista anterior (sin parpadeos a cada letra).
watch(query, (text) => {
  if (letters.value < MIN_LETTERS) {
    reset();
    return;
  }
  clearTimeout(timer);
  asked++;
  failed.value = null;
  searching.value = true;
  timer = setTimeout(() => void search(text.trim()), DELAY_MS);
});

// Otra plantilla, otras cuentas: quien ya ve lo interno de una no sale para ella.
watch(() => props.squadId, () => {
  query.value = '';
  reset();
});

async function search(text: string) {
  const ticket = ++asked;
  try {
    const found = await api.passes.recipients(props.squadId, text);
    if (ticket !== asked) return;
    results.value = found;
    answered.value = text;
    highlighted.value = 0;
  } catch (e) {
    if (ticket !== asked) return;
    failed.value = errorMessage(e);
  } finally {
    if (ticket === asked) searching.value = false;
  }
}

function choose(option: PassRecipientDto) {
  emit('update:modelValue', option);
  query.value = '';
  open.value = false;
}

async function remove() {
  emit('update:modelValue', null);
  await nextTick();
  input.value?.focus();
}

function clearQuery() {
  query.value = '';
  input.value?.focus();
}

const GAP = 4;
const MARGIN = 16;
const MIN_WIDTH = 260;
const LIST_MAX = 320;
const panelStyle = ref<Record<string, string>>({});

// Debajo del campo si cabe; si no, encima cuando ahí hay más sitio.
function place() {
  const box = root.value?.getBoundingClientRect();
  if (!box) return;
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  if (box.bottom < 0 || box.top > viewportHeight) {
    open.value = false;
    return;
  }
  const width = Math.min(Math.max(box.width, MIN_WIDTH), viewportWidth - 2 * MARGIN);
  const left = Math.min(Math.max(box.left, MARGIN), viewportWidth - MARGIN - width);
  const needed = Math.min(panel.value?.scrollHeight ?? LIST_MAX, LIST_MAX);
  const below = viewportHeight - box.bottom - GAP - MARGIN;
  const above = box.top - GAP - MARGIN;
  panelStyle.value =
    below < needed && above > below
      ? { left: `${left}px`, width: `${width}px`, bottom: `${viewportHeight - box.top + GAP}px`, maxHeight: `${Math.min(above, LIST_MAX)}px` }
      : { left: `${left}px`, width: `${width}px`, top: `${box.bottom + GAP}px`, maxHeight: `${Math.min(below, LIST_MAX)}px` };
}

// Sigue al campo cuando se mueve la página o cualquier contenedor con scroll (no el propio desplegable).
function follow(event: Event) {
  if (event.target instanceof Node && panel.value?.contains(event.target)) return;
  place();
}

function stopFollowing() {
  window.removeEventListener('scroll', follow, { capture: true });
  window.removeEventListener('resize', follow);
}

watch(showPanel, (shown) => {
  if (!shown) {
    stopFollowing();
    return;
  }
  window.addEventListener('scroll', follow, { capture: true, passive: true });
  window.addEventListener('resize', follow);
});

watch([showPanel, results, searching, failed], async () => {
  if (!showPanel.value) return;
  place();
  await nextTick();
  place();
});

function scrollToHighlighted() {
  void nextTick(() => panel.value?.querySelector<HTMLElement>(`[data-index="${highlighted.value}"]`)?.scrollIntoView({ block: 'nearest' }));
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    open.value = true;
    const count = results.value.length;
    if (count === 0) return;
    highlighted.value = (highlighted.value + (event.key === 'ArrowDown' ? 1 : -1) + count) % count;
    scrollToHighlighted();
  } else if (event.key === 'Enter') {
    // Va dentro del formulario del pase: Enter elige una cuenta, nunca genera el pase sin ella.
    event.preventDefault();
    const option = showPanel.value ? results.value[highlighted.value] : undefined;
    if (option) choose(option);
  } else if (event.key === 'Escape' && (showPanel.value || query.value)) {
    // Dentro de un modal, Escape cierra primero el desplegable y luego borra lo escrito; el modal sigue abierto.
    event.preventDefault();
    event.stopPropagation();
    if (showPanel.value) open.value = false;
    else query.value = '';
  } else if (event.key === 'Tab') {
    open.value = false;
  }
}

function onDocumentPointerDown(event: PointerEvent) {
  const target = event.target as Node;
  if (open.value && !root.value?.contains(target) && !panel.value?.contains(target)) open.value = false;
}

onMounted(() => document.addEventListener('pointerdown', onDocumentPointerDown));
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown);
  stopFollowing();
  clearTimeout(timer);
});
</script>

<template>
  <div ref="root" class="relative" data-no-track>
    <!-- Estrecha (un móvil de hasta unos 400 px), sin el icono: el tipo ya lo dice la línea de debajo y el nombre gana sitio. -->
    <div v-if="modelValue" class="@container flex items-center gap-2.5 rounded-lg border border-brand-400/60 bg-surface px-3 py-1.5 text-sm">
      <span class="hidden h-7 w-7 shrink-0 place-items-center rounded-md bg-brand-500/10 text-brand-500 @3xs:grid">
        <Icon :icon="recipientKindIcon[modelValue.kind]" class="h-3 w-3" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block break-words font-medium text-slate-900">{{ modelValue.name }}</span>
        <span class="block break-words text-xs text-slate-500">{{ modelValue.detail }}</span>
      </span>
      <button
        type="button"
        class="btn-ghost btn-sm shrink-0"
        :disabled="disabled"
        aria-label="Quitar la cuenta elegida"
        title="Quitar la cuenta elegida"
        @click="remove"
      >
        <Icon icon="xmark" class="h-3 w-3" /><span class="ml-1.5 max-[360px]:sr-only">Quitar</span>
      </button>
    </div>

    <template v-else>
      <Icon icon="magnifying-glass" class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
      <input
        :id="id"
        ref="input"
        v-model="query"
        type="text"
        maxlength="100"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="search"
        role="combobox"
        aria-autocomplete="list"
        :aria-controls="listId"
        :aria-expanded="showPanel"
        :aria-activedescendant="showPanel && results[highlighted] ? `${listId}-${highlighted}` : undefined"
        :disabled="disabled"
        placeholder="Nombre del club, del técnico o del jugador"
        class="input w-full pl-9 pr-9"
        @input="open = true"
        @focus="open = true"
        @keydown="onKeydown"
      />
      <button
        v-if="query"
        type="button"
        class="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 hover:text-slate-700"
        aria-label="Borrar lo escrito"
        title="Borrar lo escrito"
        @click="clearQuery"
      >
        <Icon icon="xmark" class="h-3.5 w-3.5" />
      </button>
    </template>

    <Teleport to="body">
      <div
        v-if="showPanel && !modelValue"
        ref="panel"
        class="fixed overflow-y-auto rounded-lg border border-line bg-surface py-1 shadow-card"
        :style="[panelStyle, { zIndex: popoverZIndex }]"
        data-no-track
      >
        <p v-if="letters < MIN_LETTERS" class="px-3 py-2 text-sm text-slate-500">Escribe al menos {{ MIN_LETTERS }} letras del nombre.</p>
        <p v-else-if="failed" class="px-3 py-2 text-sm text-danger">{{ failed }}</p>
        <p v-else-if="searching && results.length === 0" class="px-3 py-2 text-sm text-slate-500">Buscando…</p>
        <ul v-else-if="results.length > 0" :id="listId" role="listbox" aria-label="Cuentas a las que puedes mandar el pase">
          <li
            v-for="(option, i) in results"
            :id="`${listId}-${i}`"
            :key="`${option.kind}-${option.id}`"
            :data-index="i"
            role="option"
            :aria-selected="i === highlighted"
            class="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-sm text-slate-800"
            :class="i === highlighted ? 'bg-brand-500/10' : ''"
            @mousedown.prevent
            @mousemove="highlighted = i"
            @click="choose(option)"
          >
            <span class="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-surface-2 text-slate-500">
              <Icon :icon="recipientKindIcon[option.kind]" class="h-3 w-3" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block break-words">
                <template v-for="(part, p) in highlightParts(option.name, terms)" :key="p"><strong v-if="part.match" class="font-bold">{{ part.text }}</strong><template v-else>{{ part.text }}</template></template>
              </span>
              <span class="block break-words text-xs text-slate-500">{{ option.detail }}</span>
            </span>
          </li>
        </ul>
        <p v-else class="px-3 py-2 text-sm text-slate-500">
          Ninguna cuenta a la que puedas mandarlo se llama «{{ answered }}». Quien ya es de esta plantilla no sale: ya lo ve todo.
        </p>
      </div>
    </Teleport>
  </div>
</template>
