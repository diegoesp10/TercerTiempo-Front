import { mount } from '@vue/test-utils';
import { defineComponent, h, ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/api/http';
import { useAsync } from '@/composables/useAsync';
import { confirmDialog, confirmState, settleConfirm } from '@/composables/useConfirm';
import { groupByPosition } from '@/composables/usePositionGrouping';
import { useSort } from '@/composables/useSort';
import type { Position } from '@/types/api';

interface Row { name: string; goals: number | null; position: Position | null; left?: boolean }
const rows: Row[] = [
  { name: 'Óscar', goals: 3, position: 'Forward' },
  { name: 'adrián', goals: null, position: 'Goalkeeper' },
  { name: 'Bruno', goals: 3, position: 'Defender' },
  { name: 'Carlos', goals: 7, position: null },
  { name: 'Dani', goals: 1, position: 'Forward', left: true },
];

describe('orden de una tabla', () => {
  const sortOf = () => useSort(ref(rows), { name: (r: Row) => r.name, goals: (r: Row) => r.goals }, 'goals', { ascendingFirst: ['name'] });

  it('de mayor a menor, lo que no tiene dato al final y a igualdad el orden de partida', () => {
    const { sorted } = sortOf();

    expect(sorted.value.map((r) => r.name)).toEqual(['Carlos', 'Óscar', 'Bruno', 'Dani', 'adrián']);
  });

  it('el segundo clic le da la vuelta; las de texto empiezan por la A (con tildes y mayúsculas bien)', () => {
    const { sorted, sortBy, state } = sortOf();

    sortBy('goals');
    expect(sorted.value.map((r) => r.name)).toEqual(['Dani', 'Óscar', 'Bruno', 'Carlos', 'adrián']);

    sortBy('name');
    expect(state('name')).toEqual({ active: true, desc: false });
    expect(state('goals').active).toBe(false);
    expect(sorted.value.map((r) => r.name)).toEqual(['adrián', 'Bruno', 'Carlos', 'Dani', 'Óscar']);
  });
});

describe('agrupar por posición', () => {
  it('en el orden del campo, los sin posición al final y los de baja aparte', () => {
    const groups = groupByPosition(rows, (r) => r.position, true, 'Sin posición', (r) => !!r.left);

    expect(groups.map((g) => [g.label, g.rows.map((r) => r.name)])).toEqual([
      ['Porteros', ['adrián']],
      ['Defensas', ['Bruno']],
      ['Delanteros', ['Óscar']],
      ['Sin posición', ['Carlos']],
      ['De baja', ['Dani']],
    ]);
  });

  it('sin agrupar, un único grupo sin título', () => {
    const groups = groupByPosition(rows, (r) => r.position, false);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ key: 'all', label: '' });
    expect(groups[0]!.rows).toHaveLength(5);
  });
});

describe('diálogo de confirmación', () => {
  it('devuelve lo que elige el usuario', async () => {
    const answer = confirmDialog({ title: 'Borrar el vídeo', message: 'No se puede deshacer.', danger: true });

    expect(confirmState).toMatchObject({ open: true, title: 'Borrar el vídeo', confirmLabel: 'Aceptar', cancelLabel: 'Cancelar', danger: true });
    settleConfirm(true);

    await expect(answer).resolves.toBe(true);
    expect(confirmState.open).toBe(false);
  });

  it('abrir otro cancela el anterior', async () => {
    const first = confirmDialog({ title: 'Uno', message: '' });
    const second = confirmDialog({ title: 'Dos', message: '', confirmLabel: 'Enviar' });

    await expect(first).resolves.toBe(false);
    expect(confirmState.confirmLabel).toBe('Enviar');
    settleConfirm(false);
    await expect(second).resolves.toBe(false);
  });
});

describe('useAsync', () => {
  const Empty = defineComponent({ render: () => null });

  async function setup(fn: () => Promise<unknown>, options: Parameters<typeof useAsync>[1] = {}) {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/plantillas/:id', name: 'squad', component: Empty },
        { path: '/error/servidor', name: 'server-error', component: Empty },
        { path: '/:pathMatch(.*)*', name: 'not-found', component: Empty },
      ],
    });
    await router.push('/plantillas/s1');
    let state!: ReturnType<typeof useAsync>;
    const wrapper = mount(defineComponent({ setup() { state = useAsync(fn, options); return () => h('div'); } }), { global: { plugins: [router] } });
    return { state, router, wrapper };
  }

  it('carga al montar y deja los datos', async () => {
    let resolve!: (v: unknown) => void;
    const { state } = await setup(() => new Promise((r) => { resolve = r; }));

    expect(state.loading.value).toBe(true);
    resolve({ id: 's1' });
    await vi.waitFor(() => expect(state.loading.value).toBe(false));
    expect(state.data.value).toEqual({ id: 's1' });
    expect(state.error.value).toBeNull();
  });

  it('sin conexión o con un 5xx va a la página de error del servidor', async () => {
    const { state, router } = await setup(async () => { throw new ApiError(503, { detail: 'Mantenimiento' }); });

    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('server-error'));
    expect(router.currentRoute.value.query).toEqual({ status: '503', from: '/plantillas/s1' });
    expect(state.error.value).toBe('Mantenimiento');
  });

  it('un 404 va a «no encontrado»; con redirectOnError: false, el error lo pinta la vista', async () => {
    const missing = await setup(async () => { throw new ApiError(404, { detail: 'No existe' }); });
    await vi.waitFor(() => expect(missing.router.currentRoute.value.name).toBe('not-found'));

    const kept = await setup(async () => { throw new ApiError(404, { detail: 'No existe' }); }, { redirectOnError: false });
    await vi.waitFor(() => expect(kept.state.error.value).toBe('No existe'));
    expect(kept.router.currentRoute.value.name).toBe('squad');
  });

  it('solo cuenta la última llamada', async () => {
    let resolveFirst!: (v: string) => void;
    let call = 0;
    const { state } = await setup(() => (++call === 1 ? new Promise<string>((r) => { resolveFirst = r; }) : Promise.resolve('segunda')), { immediate: false });

    const first = state.run();
    const second = state.run();
    await second;
    resolveFirst('primera');
    await first;

    expect(state.data.value).toBe('segunda');
  });

  it('al desmontar ignora lo que quede en vuelo', async () => {
    let reject!: (e: unknown) => void;
    const { state, router, wrapper } = await setup(() => new Promise((_r, j) => { reject = j; }));
    const replace = vi.spyOn(router, 'replace');

    wrapper.unmount();
    reject(new ApiError(500, {}));
    await new Promise((r) => setTimeout(r));

    expect(state.error.value).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });
});
