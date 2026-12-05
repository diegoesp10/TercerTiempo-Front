import { config } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { defineComponent, h, type PropType } from 'vue';
import { afterEach, beforeEach, vi } from 'vitest';
import { busy } from '@/directives/busy';

// Lo que main.ts registra para toda la app, también en los componentes que se montan en los tests. <Icon> (Font Awesome)
// se pinta como un <i data-icon="…">: se puede buscar por el nombre del icono sin cargar los SVG.
const Icon = defineComponent({
  name: 'Icon',
  props: { icon: { type: [String, Array] as PropType<string | string[]>, required: true } },
  setup(props) {
    return () => h('i', { 'data-icon': Array.isArray(props.icon) ? props.icon.join(' ') : props.icon });
  },
});

config.global.components = { Icon };
config.global.directives = { busy };

// Ningún test sale a la red: la API se simula en cada uno (vi.spyOn sobre `api` o un fetch de mentira). Lo que se pida
// sin simular falla como sin conexión, sin esperar a un servidor que no está.
// Cada test con sus propios stores (sesión, temporada, subida...), también los de los componentes que monte.
beforeEach(() => {
  const pinia = createPinia();
  setActivePinia(pinia);
  config.global.plugins = [pinia];
});

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => Promise.reject(new TypeError(`Sin red en los tests: ${String(input)}`))));
});

// Lo que un test deja en el navegador no lo ve el siguiente (sesión, temporada, subidas a medias, cola de la taquilla...).
afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  document.body.innerHTML = '';
});
