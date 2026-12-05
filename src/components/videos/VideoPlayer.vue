<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import Plyr from 'plyr';
import 'plyr/dist/plyr.css';
import BrandMark from '@/components/layout/BrandMark.vue';

// Visor del partido sobre Plyr: el navegador pide el archivo por rangos (la API responde 206), así que se puede saltar
// en la línea de tiempo sin descargarlo entero. Mientras el navegador espera datos se muestra el logo animado. Con start
// (segundos) empieza ahí y en marcha; seek() salta a otro momento sin volver a cargar el vídeo. «watched» avisa una vez
// por vídeo cuando se lleva un rato viéndolo de verdad: es lo que cuenta como visualización.
// Sin crossorigin: con los vídeos en Cloudflare R2 el servicio de vídeo responde con un enlace firmado de R2, y en modo CORS
// el bucket tendría que permitir la web; el reproductor no lee los fotogramas (ni lienzo ni subtítulos), así que no hace falta.
const props = defineProps<{ src: string; type: string; title?: string; start?: number | null }>();
const emit = defineEmits<{ watched: [] }>();

const video = ref<HTMLVideoElement | null>(null);
const buffering = ref(false);
const failed = ref(false);
let player: Plyr | null = null;

// Una visualización no es abrir el vídeo: se suman los segundos de vídeo que avanzan reproduciéndose (los saltos en la
// línea de tiempo no cuentan) y al llegar a WATCHED_SECONDS se avisa. El servicio de vídeo pide a su vez unos segundos
// desde que dio el ticket, así que ni a doble velocidad cuenta antes de tiempo.
const WATCHED_SECONDS = 10;
let watchedFor = 0;
let lastTime: number | null = null;
let notified = false;
function resetWatched() {
  watchedFor = 0;
  lastTime = null;
  notified = false;
}
function trackWatched(element: HTMLVideoElement) {
  if (notified) return;
  if (element.paused || element.seeking) {
    lastTime = null;
    return;
  }
  const now = element.currentTime;
  // timeupdate llega varias veces por segundo: un paso mayor que unos segundos de vídeo es un salto, no reproducción.
  const step = lastTime === null ? 0 : now - lastTime;
  if (step > 0 && step <= 2 * Math.max(1, element.playbackRate)) watchedFor += step;
  lastTime = now;
  if (watchedFor >= WATCHED_SECONDS) {
    notified = true;
    emit('watched');
  }
}

// Hasta que el navegador conoce la duración no se puede saltar: se guarda el último salto pedido y se hace entonces.
let pendingSeek: number | null = null;
function jump(element: HTMLVideoElement, seconds: number) {
  const end = Number.isFinite(element.duration) ? element.duration : seconds;
  element.currentTime = Math.min(Math.max(0, seconds), end);
  // Sin un clic reciente el navegador puede no dejar arrancar solo: se queda parado en su sitio, listo para darle al play.
  void element.play()?.catch(() => undefined);
}
function seek(seconds: number) {
  const element = video.value;
  if (!element) return;
  if (element.readyState >= HTMLMediaElement.HAVE_METADATA) {
    jump(element, seconds);
    return;
  }
  if (pendingSeek === null) {
    element.addEventListener('loadedmetadata', () => {
      const target = pendingSeek;
      pendingSeek = null;
      if (target !== null) jump(element, target);
    }, { once: true });
  }
  pendingSeek = seconds;
}
defineExpose({ seek });

// Como en YouTube: doble clic (o dos toques en el móvil) en el tercio izquierdo o derecho del vídeo salta SKIP_SECONDS
// atrás o adelante; en el centro sigue poniendo la pantalla completa, que lo hace Plyr. Mientras se ve el aviso, cada toque
// más en el mismo lado suma otros SKIP_SECONDS. El aviso va dentro del contenedor de Plyr para verse también a pantalla
// completa.
const SKIP_SECONDS = 10;
const DOUBLE_TAP_MS = 300;
const HINT_MS = 700;
type Side = 'back' | 'forward';
const plyrBox = shallowRef<HTMLElement | null>(null);
const skipHint = ref<{ side: Side; seconds: number } | null>(null);
let hintTimer: ReturnType<typeof setTimeout> | null = null;
let lastTap: { at: number; side: Side | null } | null = null;
let touchSkipAt = 0;
let clickTimer: ReturnType<typeof setTimeout> | null = null;

function sideOf(box: HTMLElement, clientX: number): Side | null {
  const rect = box.getBoundingClientRect();
  const x = (clientX - rect.left) / rect.width;
  return x < 1 / 3 ? 'back' : x > 2 / 3 ? 'forward' : null;
}

function onControls(box: HTMLElement, target: EventTarget | null) {
  return target instanceof Node && !!box.querySelector('.plyr__controls')?.contains(target);
}

function skip(side: Side) {
  const element = video.value;
  if (!element) return;
  const delta = side === 'back' ? -SKIP_SECONDS : SKIP_SECONDS;
  const end = Number.isFinite(element.duration) ? element.duration : element.currentTime + delta;
  element.currentTime = Math.min(Math.max(0, element.currentTime + delta), end);
  skipHint.value = { side, seconds: (skipHint.value?.side === side ? skipHint.value.seconds : 0) + SKIP_SECONDS };
  if (hintTimer) clearTimeout(hintTimer);
  hintTimer = setTimeout(() => { skipHint.value = null; }, HINT_MS);
}

function attachSkips(box: HTMLElement) {
  // Con el ratón, en los lados un clic puede ser el primero de un doble clic: si Plyr lo atendiese, el vídeo se pararía y
  // volvería a arrancar en cada salto. Ahí el clic suelto pausa o reanuda tras esperar DOUBLE_TAP_MS a ver si llega otro.
  box.addEventListener('click', (event) => {
    if ((event as PointerEvent).pointerType !== 'mouse' || onControls(box, event.target)) return;
    if (!sideOf(box, event.clientX)) return;
    event.stopPropagation();
    if (clickTimer) clearTimeout(clickTimer);
    clickTimer = null;
    if (event.detail > 1) return;
    clickTimer = setTimeout(() => {
      clickTimer = null;
      player?.togglePlay();
    }, DOUBLE_TAP_MS);
  }, { capture: true });
  // En captura, antes que el doble clic de Plyr: en los lados salta y no deja que ponga la pantalla completa.
  box.addEventListener('dblclick', (event) => {
    if (onControls(box, event.target)) return;
    const side = sideOf(box, event.clientX);
    if (!side) return;
    event.preventDefault();
    event.stopPropagation();
    // El móvil también manda un doble clic tras los dos toques: ese salto ya está hecho.
    if (Date.now() - touchSkipAt < 600) return;
    skip(side);
  }, { capture: true });
  box.addEventListener('pointerup', (event) => {
    if (event.pointerType !== 'touch' || onControls(box, event.target)) return;
    const side = sideOf(box, event.clientX);
    const now = Date.now();
    const again = side && skipHint.value?.side === side && now - touchSkipAt < HINT_MS;
    const double = side && lastTap?.side === side && now - lastTap.at < DOUBLE_TAP_MS;
    if (side && (again || double)) {
      touchSkipAt = now;
      lastTap = null;
      skip(side);
      return;
    }
    lastTap = { at: now, side };
  });
}

function attach() {
  if (!video.value) return;
  player = new Plyr(video.value, {
    // Iconos y vídeo en blanco servidos por la propia web: por defecto Plyr los pide a cdn.plyr.io, que la política de
    // seguridad no deja cargar. El vídeo en blanco es el que pone al cerrar o cambiar de vídeo para cortar la descarga.
    iconUrl: '/vendor/plyr/plyr.svg',
    blankVideo: '/vendor/plyr/blank.mp4',
    controls: ['play-large', 'rewind', 'play', 'fast-forward', 'progress', 'current-time', 'duration', 'mute', 'volume', 'settings', 'pip', 'fullscreen'],
    settings: ['speed'],
    speed: { selected: 1, options: [0.5, 0.75, 1, 1.25, 1.5, 2] },
    seekTime: 10,
    keyboard: { focused: true, global: false },
    tooltips: { controls: true, seek: true },
    i18n: {
      play: 'Reproducir', pause: 'Pausar', rewind: 'Retroceder {seektime} s', fastForward: 'Avanzar {seektime} s', mute: 'Silenciar', unmute: 'Activar sonido', settings: 'Ajustes', speed: 'Velocidad',
      normal: 'Normal', enterFullscreen: 'Pantalla completa', exitFullscreen: 'Salir de pantalla completa', pip: 'Ventana flotante',
      currentTime: 'Tiempo actual', duration: 'Duración', volume: 'Volumen', seek: 'Buscar', seekLabel: '{currentTime} de {duration}',
    },
  });
  const element = video.value;
  plyrBox.value = element.closest<HTMLElement>('.plyr');
  if (plyrBox.value) attachSkips(plyrBox.value);
  element.addEventListener('waiting', () => { buffering.value = true; });
  element.addEventListener('stalled', () => { if (!element.paused) buffering.value = true; });
  element.addEventListener('playing', () => { buffering.value = false; });
  element.addEventListener('canplay', () => { buffering.value = false; });
  element.addEventListener('pause', () => { buffering.value = false; });
  element.addEventListener('error', () => { failed.value = true; buffering.value = false; });
  element.addEventListener('timeupdate', () => trackWatched(element));
  element.addEventListener('seeking', () => { lastTime = null; });
}

onMounted(() => {
  attach();
  if (props.start != null) seek(props.start);
});
watch(() => props.src, () => { failed.value = false; buffering.value = false; resetWatched(); player?.source && (player.source = { type: 'video', title: props.title, sources: [{ src: props.src, type: props.type }] }); });
onBeforeUnmount(() => {
  if (hintTimer) clearTimeout(hintTimer);
  if (clickTimer) clearTimeout(clickTimer);
  player?.destroy();
  player = null;
});
</script>

<template>
  <div class="tt-player relative overflow-hidden rounded-xl bg-black">
    <video ref="video" playsinline preload="metadata">
      <source :src="src" :type="type" />
      Tu navegador no reproduce este formato.
    </video>
    <div v-if="buffering && !failed" class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/40">
      <BrandMark animated class="h-12 w-12" />
      <span class="text-xs font-semibold uppercase tracking-[0.18em] text-white/80">Cargando vídeo…</span>
    </div>
    <div v-if="failed" class="absolute inset-0 flex items-center justify-center bg-black/70 px-6 text-center text-sm text-white">
      No se ha podido reproducir el vídeo. Comprueba que el archivo sea MP4 (H.264) o WebM.
    </div>
    <Teleport v-if="plyrBox" :to="plyrBox">
      <Transition enter-from-class="opacity-0" leave-to-class="opacity-0" enter-active-class="transition-opacity duration-150" leave-active-class="transition-opacity duration-300">
        <div
          v-if="skipHint"
          class="tt-skip-hint pointer-events-none absolute inset-y-0 flex w-1/3 items-center justify-center"
          :class="skipHint.side === 'back' ? 'left-0' : 'right-0'"
          aria-hidden="true"
        >
          <div class="flex flex-col items-center gap-1 rounded-full bg-black/55 px-5 py-4 text-white">
            <Icon :icon="skipHint.side === 'back' ? 'backward' : 'forward'" class="h-5 w-5" />
            <span class="font-figures text-xs font-semibold tabular-nums">{{ skipHint.side === 'back' ? '−' : '+' }}{{ skipHint.seconds }} s</span>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style>
.tt-player {
  --plyr-color-main: var(--t-brand-500);
  --plyr-video-control-color: #fff;
  --plyr-menu-background: var(--t-surface);
  --plyr-menu-color: var(--t-slate-900);
  --plyr-font-family: inherit;
}
.tt-player .plyr {
  border-radius: 0.75rem;
}
.tt-player .plyr--video {
  max-height: 70vh;
}
/* Plyr pone min-width: 200px; en un móvil de 280 px la tarjeta deja menos y el contenedor recortaba la pantalla completa. */
.tt-player .plyr {
  container-type: inline-size;
  min-width: 0;
}
.tt-skip-hint {
  z-index: 2;
}
/* En un reproductor estrecho (el móvil en vertical) los controles no caben: fuera los botones de ±10 s (quedan los dos
   toques a los lados), la ventana flotante y la barra del volumen (queda el botón de silenciar). */
@container (max-width: 479px) {
  .tt-player .plyr__controls [data-plyr='rewind'],
  .tt-player .plyr__controls [data-plyr='fast-forward'],
  .tt-player .plyr__controls [data-plyr='pip'],
  .tt-player .plyr__volume input[type='range'] {
    display: none;
  }
}
/* Más estrecho todavía (un móvil de 280 px, dentro de la tarjeta) la barra de progreso se quedaba sin sitio: fuera también
   el tiempo y la velocidad. */
@container (max-width: 259px) {
  .tt-player .plyr__controls .plyr__time,
  .tt-player .plyr__controls .plyr__menu {
    display: none;
  }
}
</style>
