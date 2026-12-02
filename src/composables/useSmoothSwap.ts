import { nextTick, type Ref } from 'vue';

const DURATION_MS = 220;
const EASING = 'cubic-bezier(0.2, 0, 0, 1)';

const prefersLessMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Para cambiar de golpe lo que enseña una caja (otro partido, la lista con un pase más) sin que salte: mide su altura
 * antes y después del cambio y la lleva de una a otra en 220 ms, y lo nuevo termina de aparecer con un fundido desde lo
 * atenuado que estuviera (`.is-refreshing` mientras carga; desde transparente si antes había un esqueleto). Fuera de
 * esa animación la caja tiene su altura natural y no recorta nada, así lo de dentro (desplegables, avisos) sigue igual.
 * Quien pide menos movimiento ve el cambio directo.
 *
 * `swap(apply)`: `apply` cambia los datos; se espera a que Vue pinte lo nuevo para medirlo.
 */
export function useSmoothSwap(box: Ref<HTMLElement | null>, content?: Ref<HTMLElement | null>) {
  let height: Animation | null = null;
  let fade: Animation | null = null;
  let clipped: { el: HTMLElement; overflow: string } | null = null;

  // Deja la caja como estaba: sin altura fija ni recorte, aunque la animación anterior no hubiera terminado.
  function settle() {
    const running = height;
    height = null;
    running?.cancel();
    fade?.cancel();
    fade = null;
    if (clipped) {
      clipped.el.style.overflow = clipped.overflow;
      clipped = null;
    }
  }

  async function swap(apply: () => void) {
    const el = box.value;
    if (!el || typeof el.animate !== 'function' || prefersLessMotion()) {
      settle();
      apply();
      return;
    }

    // Lo que se ve ahora, también a mitad de una animación anterior: de ahí parte la siguiente. Si aún no había contenido
    // (estaba el esqueleto), el nuevo entra desde transparente.
    const from = el.getBoundingClientRect().height;
    const shown = content?.value ? Number(getComputedStyle(content.value).opacity) : 0;
    settle();
    apply();
    await nextTick();
    if (!el.isConnected) return;

    const to = el.getBoundingClientRect().height;
    if (Math.abs(to - from) >= 1) {
      clipped = { el, overflow: el.style.overflow };
      el.style.overflow = 'hidden';
      const animation = el.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: DURATION_MS, easing: EASING });
      height = animation;
      animation.onfinish = () => {
        if (height === animation) settle();
      };
    }

    const fresh = content?.value;
    if (fresh && shown < 0.98) fade = fresh.animate([{ opacity: shown }, { opacity: 1 }], { duration: DURATION_MS, easing: 'ease-out' });
  }

  return { swap };
}
