<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue';
import { popoverZIndex } from '@/composables/useModalStack';

// Ayuda que no ocupa sitio en la página: un botón «i» que la enseña al pasar el ratón por encima y la deja fija al
// pulsarlo (en el móvil, que no tiene ratón, se abre así). Se cierra al apartar el ratón si no se fijó, al pulsarlo otra
// vez, al pulsar fuera o con Escape. Va a <body> para que ninguna caja la recorte y se coloca siempre dentro de la
// pantalla: debajo del botón si cabe y, si no, encima.
defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{ label: string; width?: number }>(), { width: 320 });

const GAP = 6;
const MARGIN = 12;
const HOVER_CLOSE_MS = 150;

const trigger = ref<HTMLButtonElement | null>(null);
const panel = ref<HTMLDivElement | null>(null);
const hovering = ref(false);
const pinned = ref(false);
const open = computed(() => pinned.value || hovering.value);
const panelId = `info-${useId()}`;
const panelStyle = ref<Record<string, string>>({ visibility: 'hidden' });
let closeTimer: ReturnType<typeof setTimeout> | null = null;

function cancelClose() {
  if (closeTimer) clearTimeout(closeTimer);
  closeTimer = null;
}

function enter(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return;
  cancelClose();
  hovering.value = true;
}

// Entre el botón y el panel hay un hueco: se espera un poco para que dé tiempo a llegar al panel con el ratón.
function leave(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return;
  cancelClose();
  closeTimer = setTimeout(() => { hovering.value = false; }, HOVER_CLOSE_MS);
}

function toggle() {
  cancelClose();
  if (pinned.value) {
    pinned.value = false;
    hovering.value = false;
  } else {
    pinned.value = true;
  }
}

function close() {
  cancelClose();
  pinned.value = false;
  hovering.value = false;
}

function place() {
  const box = trigger.value?.getBoundingClientRect();
  if (!box) return;
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  const width = Math.min(props.width, viewportWidth - 2 * MARGIN);
  const left = Math.min(Math.max(box.left + box.width / 2 - width / 2, MARGIN), viewportWidth - MARGIN - width);
  const height = panel.value?.offsetHeight ?? 0;
  const below = viewportHeight - box.bottom - GAP - MARGIN;
  const upward = height > below && box.top - GAP - MARGIN > below;
  panelStyle.value = upward
    ? { left: `${left}px`, width: `${width}px`, bottom: `${viewportHeight - box.top + GAP}px` }
    : { left: `${left}px`, width: `${width}px`, top: `${box.bottom + GAP}px` };
}

function onPointerDown(event: PointerEvent) {
  const target = event.target as Node | null;
  if (target && (trigger.value?.contains(target) || panel.value?.contains(target))) return;
  close();
}

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return;
  close();
  trigger.value?.focus();
}

function stopListening() {
  window.removeEventListener('scroll', place, { capture: true });
  window.removeEventListener('resize', place);
  document.removeEventListener('pointerdown', onPointerDown, { capture: true });
  document.removeEventListener('keydown', onKeydown);
}

watch(open, async (isOpen) => {
  stopListening();
  if (!isOpen) {
    panelStyle.value = { visibility: 'hidden' };
    return;
  }
  // Primero se mide el panel (sin verse) y después se coloca: si no cabe debajo, va encima.
  await nextTick();
  place();
  window.addEventListener('scroll', place, { capture: true, passive: true });
  window.addEventListener('resize', place);
  document.addEventListener('pointerdown', onPointerDown, { capture: true });
  document.addEventListener('keydown', onKeydown);
});

onBeforeUnmount(() => {
  cancelClose();
  stopListening();
});
</script>

<template>
  <button
    ref="trigger"
    v-bind="$attrs"
    type="button"
    class="inline-grid h-7 w-7 shrink-0 place-items-center rounded-full transition-colors"
    :class="open ? 'bg-accent-400/10 text-accent-400' : 'text-slate-400 hover:text-accent-400'"
    :aria-label="label"
    :aria-expanded="open"
    :aria-controls="panelId"
    @click="toggle"
    @pointerenter="enter"
    @pointerleave="leave"
  >
    <Icon icon="circle-info" class="h-4 w-4" />
  </button>
  <Teleport to="body">
    <div
      v-if="open"
      :id="panelId"
      ref="panel"
      role="region"
      :aria-label="label"
      class="fixed rounded-lg border border-line bg-surface p-3 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-slate-600 shadow-card"
      :style="[panelStyle, { zIndex: popoverZIndex }]"
      @pointerenter="enter"
      @pointerleave="leave"
    >
      <slot />
    </div>
  </Teleport>
</template>
