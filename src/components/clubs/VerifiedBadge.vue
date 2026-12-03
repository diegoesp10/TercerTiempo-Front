<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue';
import { popoverZIndex } from '@/composables/useModalStack';

/**
 * Insignia de cuenta verificada: el club, el técnico o el jugador ha aceptado el correo que le llegó al darse de alta,
 * así que está dentro de Tercer Tiempo. Va pegada a su nombre (buscador, Equipos, ficha del equipo, plantilla, cuerpo
 * técnico, fichas y paneles) y, al pasar el ratón o al pulsarla, abre una tarjeta con desde cuándo lo está. Dentro de un
 * enlace (`in-link`, p. ej. una tarjeta de equipo) no es un botón: al pulsarla enseña la tarjeta en vez de seguir el
 * enlace. La tarjeta va a <body> para que ninguna caja la recorte y se coloca siempre dentro de la pantalla, como la
 * ayuda «i».
 */
defineOptions({ inheritAttrs: false });
const props = withDefaults(
  defineProps<{
    since: string;
    name?: string | null;
    kind?: 'club' | 'coach' | 'player';
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
    inLink?: boolean;
  }>(),
  { name: null, kind: 'club', size: 'sm', inLink: false },
);

const KINDS = {
  club: {
    title: 'Club verificado',
    text: 'El club ha confirmado su cuenta desde el correo con el que se dio de alta: está dentro de Tercer Tiempo y lo que publica lo publica el club.',
  },
  coach: {
    title: 'Técnico verificado',
    text: 'Ha confirmado su cuenta desde el correo con el que se dio de alta: está dentro de Tercer Tiempo y es quien dice ser.',
  },
  player: {
    title: 'Jugador verificado',
    text: 'Ha confirmado su cuenta desde el correo con el que se dio de alta: está dentro de Tercer Tiempo y es quien dice ser.',
  },
} as const;

const GAP = 8;
const MARGIN = 12;
const WIDTH = 272;
const HOVER_CLOSE_MS = 150;

// El sello: un círculo con diez ondas suaves (se calcula una vez) y el tic encima.
const SEAL = (() => {
  const points: string[] = [];
  for (let i = 0; i < 120; i++) {
    const angle = (i / 120) * Math.PI * 2;
    const radius = 10.3 + 0.9 * Math.cos(10 * angle);
    points.push(`${(12 + radius * Math.sin(angle)).toFixed(2)} ${(12 - radius * Math.cos(angle)).toFixed(2)}`);
  }
  return `M${points.join('L')}Z`;
})();

const sizes = { xs: 'h-3.5 w-3.5', sm: 'h-4 w-4', md: 'h-5 w-5', lg: 'h-6 w-6', xl: 'h-7 w-7 sm:h-8 sm:w-8' } as const;

const monthYear = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });
const fullDate = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
const sinceDate = computed(() => new Date(props.since));
const sinceMonth = computed(() => monthYear.format(sinceDate.value));
const sinceDay = computed(() => fullDate.format(sinceDate.value));
const copy = computed(() => KINDS[props.kind]);
const label = computed(() => `${copy.value.title} desde ${sinceMonth.value}`);

const trigger = ref<HTMLElement | null>(null);
const panel = ref<HTMLDivElement | null>(null);
const hovering = ref(false);
const pinned = ref(false);
const open = computed(() => pinned.value || hovering.value);
const panelId = `verified-${useId()}`;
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

function leave(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return;
  cancelClose();
  closeTimer = setTimeout(() => { hovering.value = false; }, HOVER_CLOSE_MS);
}

function toggle(event: MouseEvent) {
  // Dentro de un enlace, pulsar la insignia no lleva a ningún sitio: solo abre la tarjeta.
  if (props.inLink) {
    event.preventDefault();
    event.stopPropagation();
  }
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
  const width = Math.min(WIDTH, viewportWidth - 2 * MARGIN);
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
  if (!props.inLink) trigger.value?.focus();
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
  <component
    :is="inLink ? 'span' : 'button'"
    ref="trigger"
    v-bind="$attrs"
    :type="inLink ? undefined : 'button'"
    :role="inLink ? 'img' : undefined"
    class="verified-badge inline-flex shrink-0 items-center justify-center align-[-0.125em] text-brand-500 outline-none transition-transform duration-150 hover:scale-110 focus-visible:scale-110 focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
    :class="[sizes[size], inLink ? 'cursor-help' : 'cursor-pointer rounded-full']"
    :aria-label="label"
    :aria-expanded="inLink ? undefined : open"
    :aria-controls="inLink ? undefined : panelId"
    @click="toggle"
    @pointerenter="enter"
    @pointerleave="leave"
  >
    <svg viewBox="0 0 24 24" class="h-full w-full" aria-hidden="true">
      <path :d="SEAL" fill="currentColor" />
      <path d="M7.6 12.4l3 3 5.9-6.4" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </component>
  <Teleport to="body">
    <div
      v-if="open"
      :id="panelId"
      ref="panel"
      role="region"
      :aria-label="label"
      class="verified-card fixed overflow-hidden rounded-xl border border-line bg-surface text-left font-normal normal-case tracking-normal shadow-card"
      :style="[panelStyle, { zIndex: popoverZIndex }]"
      @pointerenter="enter"
      @pointerleave="leave"
    >
      <div class="flex items-center gap-3 border-b border-line bg-brand-500/10 px-4 py-3">
        <svg viewBox="0 0 24 24" class="verified-card-seal h-9 w-9 shrink-0 text-brand-500" aria-hidden="true">
          <path :d="SEAL" fill="currentColor" />
          <path d="M7.6 12.4l3 3 5.9-6.4" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <div class="min-w-0">
          <p class="font-display text-base font-extrabold leading-tight tracking-tight text-slate-900">{{ copy.title }}</p>
          <p v-if="name" class="break-words text-xs font-medium text-slate-600">{{ name }}</p>
        </div>
      </div>
      <div class="space-y-2.5 px-4 py-3 text-xs leading-relaxed text-slate-600">
        <p>{{ copy.text }}</p>
        <p class="flex items-center gap-2 font-semibold text-slate-900">
          <Icon icon="calendar-check" class="h-3.5 w-3.5 shrink-0 text-brand-500" />
          <span>Verificado desde <time :datetime="since" :title="sinceDay">{{ sinceMonth }}</time></span>
        </p>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* Al abrirse, el sello de la tarjeta entra con un pequeño giro; sin animación si el sistema lo pide. */
@media (prefers-reduced-motion: no-preference) {
  .verified-card {
    animation: verified-card-in 160ms ease-out;
  }
  .verified-card-seal {
    animation: verified-seal-in 420ms cubic-bezier(0.34, 1.56, 0.64, 1);
  }
}

@keyframes verified-card-in {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
}

@keyframes verified-seal-in {
  from {
    transform: scale(0.6) rotate(-40deg);
  }
}
</style>
