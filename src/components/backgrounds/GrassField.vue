<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { anyLayerOpen } from '@/composables/useModalStack';
import { whenIdle } from '@/utils/idle';

const photo = ref<HTMLImageElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const showPhoto = ref(false);
const showMotion = ref(false);

const FRAME_MS = 1000 / 24;
const IDLE_MS = 20_000;
const DEPTH_SRC = '/textures/grass/pitch-sideline.depth.png';
// Con el ratón, cada punto se desplaza un 3 % de la altura del césped por su distancia al plano fijo del mapa
// (0,2): lo más cercano, hasta un 2,4 %, y lo más lejano, un 0,6 % hacia el otro lado.
const LOOK_STRENGTH = 0.03;
const LOOK_EASING_MS = 150;
const WAKE_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

let unmounted = false;
let wake: (() => void) | undefined;
let dispose: (() => void) | undefined;

onMounted(async () => {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return;
  await whenIdle();
  if (!unmounted) showPhoto.value = true;
});

async function startWind() {
  const image = photo.value;
  const target = canvas.value;
  const stage = image?.parentElement;
  if (!image || !target || !stage) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const smallScreen = window.matchMedia('(pointer: coarse), (max-width: 767px)');
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (reducedMotion.matches || smallScreen.matches || (nav.deviceMemory ?? 8) <= 4) return;
  const context = target.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!context) return;

  const depthImage = new Image();
  depthImage.decoding = 'async';
  depthImage.src = DEPTH_SRC;
  const depthLoaded = depthImage.decode().then(() => true, () => false);

  const THREE = await import('three');
  const hasDepth = await depthLoaded;
  if (unmounted) return;

  const renderer = new THREE.WebGLRenderer({ canvas: target, context, alpha: false, antialias: false });
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Al desplazar la foto, en los bordes se refleja en lugar de estirar la última fila de píxeles.
  texture.wrapS = THREE.MirroredRepeatWrapping;
  texture.wrapT = THREE.MirroredRepeatWrapping;
  texture.needsUpdate = true;
  // Sin el mapa, todo queda a la misma profundidad y solo hay viento.
  const depth = hasDepth ? new THREE.Texture(depthImage) : new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  depth.colorSpace = THREE.NoColorSpace;
  depth.needsUpdate = true;
  const uniforms = {
    uPhoto: { value: texture },
    uDepth: { value: depth },
    uCrop: { value: new THREE.Vector2(1, 1) },
    uPhotoPixel: { value: new THREE.Vector2(1, 1) },
    uLook: { value: new THREE.Vector2(0, 0) },
    uLookPixels: { value: 0 },
    uTime: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 vPhoto;
      uniform vec2 uCrop;
      void main() {
        vPhoto = vec2(0.5 + (uv.x - 0.5) * uCrop.x, 1.0 - (1.0 - uv.y) * uCrop.y);
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vPhoto;
      uniform sampler2D uPhoto;
      uniform sampler2D uDepth;
      uniform vec2 uPhotoPixel;
      uniform vec2 uLook;
      uniform float uLookPixels;
      uniform float uTime;

      float grassMask(vec3 color) {
        return smoothstep(0.014, 0.055, color.g - max(color.r, color.b));
      }

      void main() {
        // Lo claro del mapa (cerca) se mueve con el ratón; lo que está a 0.2, quieto, y lo de detrás, al revés.
        float near = texture2D(uDepth, vPhoto).r;
        vec2 photo = vPhoto + uLook * vec2(1.0, 0.6) * (near - 0.2) * uLookPixels * uPhotoPixel;

        vec3 original = texture2D(uPhoto, photo).rgb;
        float foreground = 1.0 - smoothstep(0.10, 0.53, photo.y);
        float grass = grassMask(original) * foreground;

        // Rachas superpuestas de menos de dos píxeles. La pintura y el horizonte quedan fijos.
        float gust = sin(dot(photo, vec2(19.0, 24.0)) - 0.95 * uTime);
        float flutter = sin(dot(photo, vec2(58.0, -47.0)) + 1.65 * uTime);
        vec2 drift = vec2(1.3 * gust + 0.5 * flutter, 0.35 * gust - 0.15 * flutter);
        vec3 displaced = texture2D(uPhoto, photo + drift * uPhotoPixel * foreground).rgb;
        vec3 color = mix(original, displaced, grass * grassMask(displaced));

        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const geometry = new THREE.PlaneGeometry(2, 2);
  const plate = new THREE.Mesh(geometry, material);
  plate.frustumCulled = false;
  scene.add(plate);

  let frame = 0;
  let lastDraw = 0;
  let lastInput = performance.now();
  let contextLost = false;
  const lookTarget = new THREE.Vector2(0, 0);
  const canAnimate = () => !contextLost && !reducedMotion.matches && !smallScreen.matches;
  const shouldAnimate = () => canAnimate() && !document.hidden && !anyLayerOpen.value && performance.now() - lastInput < IDLE_MS;
  const draw = () => renderer.render(scene, camera);

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height) return;
    const fit = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const displayWidth = image.naturalWidth * fit;
    const displayHeight = image.naturalHeight * fit;
    // En pantallas de alta densidad, tantos píxeles como tiene la foto y no más: si no, al empezar el viento el césped
    // se vería más borroso que la imagen fija.
    renderer.setPixelRatio(Math.max(1, Math.min(window.devicePixelRatio || 1, 1 / fit)));
    renderer.setSize(width, height, false);
    // Mismo encuadre que object-fit: cover y object-position: center top.
    uniforms.uCrop.value.set(width / displayWidth, height / displayHeight);
    uniforms.uPhotoPixel.value.set(1 / displayWidth, 1 / displayHeight);
    uniforms.uLookPixels.value = hasDepth ? LOOK_STRENGTH * height : 0;
    if (showMotion.value && !document.hidden) draw();
  };

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    lastDraw = 0;
  };
  const tick = (now: number) => {
    if (!shouldAnimate()) {
      stop();
      return;
    }
    frame = requestAnimationFrame(tick);
    if (lastDraw && now - lastDraw < FRAME_MS) return;
    const elapsed = lastDraw ? Math.min(now - lastDraw, 100) : 0;
    uniforms.uTime.value += elapsed / 1000;
    uniforms.uLook.value.lerp(lookTarget, 1 - Math.exp(-elapsed / LOOK_EASING_MS));
    lastDraw = now;
    draw();
    showMotion.value = true;
  };
  const sync = () => {
    if (!canAnimate()) showMotion.value = false;
    if (!shouldAnimate()) stop();
    else if (!frame) frame = requestAnimationFrame(tick);
  };
  const onActivity = () => {
    lastInput = performance.now();
    sync();
  };
  const onContextLost = () => {
    contextLost = true;
    sync();
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    lookTarget.set((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2);
  };
  const onPointerLeave = () => lookTarget.set(0, 0);

  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();
  for (const event of WAKE_EVENTS) window.addEventListener(event, onActivity, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onPointerLeave);
  document.addEventListener('visibilitychange', onActivity);
  reducedMotion.addEventListener('change', onActivity);
  smallScreen.addEventListener('change', onActivity);
  target.addEventListener('webglcontextlost', onContextLost);
  wake = onActivity;
  sync();

  dispose = () => {
    stop();
    observer.disconnect();
    for (const event of WAKE_EVENTS) window.removeEventListener(event, onActivity);
    window.removeEventListener('pointermove', onPointerMove);
    document.documentElement.removeEventListener('pointerleave', onPointerLeave);
    document.removeEventListener('visibilitychange', onActivity);
    reducedMotion.removeEventListener('change', onActivity);
    smallScreen.removeEventListener('change', onActivity);
    target.removeEventListener('webglcontextlost', onContextLost);
    geometry.dispose();
    material.dispose();
    texture.dispose();
    depth.dispose();
    renderer.dispose();
  };
}

watch(anyLayerOpen, () => wake?.());
onBeforeUnmount(() => {
  unmounted = true;
  dispose?.();
});
</script>

<template>
  <div class="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-canvas" aria-hidden="true">
    <div class="grass-stage">
      <img
        v-if="showPhoto"
        ref="photo"
        class="grass-plate"
        src="/textures/grass/pitch-sideline.webp"
        width="2172"
        height="724"
        alt=""
        fetchpriority="low"
        decoding="async"
        @load="startWind"
      />
      <canvas ref="canvas" class="grass-plate" :hidden="!showMotion" />
    </div>
    <div class="grass-veil" />
  </div>
</template>

<style scoped>
.grass-stage,
.grass-veil {
  position: absolute;
  inset-inline: 0;
  inset-block-end: 0;
  block-size: clamp(300px, max(45vh, 33.4vw), 68vh);
}

.grass-plate {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  object-fit: cover;
  object-position: center top;
}

.grass-veil {
  background: linear-gradient(
    to bottom,
    var(--t-canvas) 0%,
    color-mix(in srgb, var(--t-canvas) 58%, transparent) 4%,
    color-mix(in srgb, var(--t-canvas) 24%, transparent) 11%,
    color-mix(in srgb, var(--t-canvas) 10%, transparent) 26%,
    transparent 52%
  );
}

:root[data-theme='dark'] .grass-stage {
  filter: brightness(0.65) saturate(0.84);
}
</style>
