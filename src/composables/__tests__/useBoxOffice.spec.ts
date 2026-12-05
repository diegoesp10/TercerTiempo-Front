import { effectScope } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { ApiError } from '@/api/http';
import { boxOfficeDevice, newId, useBoxOffice } from '@/composables/useBoxOffice';
import { boxOffice, boxOfficeTicket } from '@/test/factories';
import type { BoxOfficeDto, BoxOfficeEntriesResultDto, BoxOfficeOperationInput, BoxOfficeTarget } from '@/types/attendance';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const target: BoxOfficeTarget = { kind: 'club', matchId: 'match-1' };
const general = boxOfficeTicket({ id: 'general', name: 'General', priceCents: 500 });

/**
 * Una taquilla abierta en la API: lo que llega se suma (Enter) o se resta (Undo) a las cifras de este móvil, como hace la
 * API. Cada test puede cambiar cómo responde.
 */
function server(initial: Partial<BoxOfficeDto> = {}) {
  let state = boxOffice({ matchId: 'match-1', tickets: [general], ...initial });
  const apply = (operations: BoxOfficeOperationInput[]): BoxOfficeDto => {
    for (const op of operations) {
      const delta = op.kind === 'Enter' ? 1 : -1;
      if (op.ticketId === null) {
        state = { ...state, freeEntries: state.freeEntries + delta, freeEntriesMine: state.freeEntriesMine + delta };
        continue;
      }
      state = {
        ...state,
        tickets: state.tickets.map((t) => (t.id === op.ticketId ? { ...t, count: t.count + delta, mine: t.mine + delta, amountCents: (t.count + delta) * t.priceCents } : t)),
      };
    }
    const people = state.freeEntries + state.tickets.reduce((n, t) => n + t.count, 0);
    state = { ...state, people, peopleMine: people, stamp: `stamp-${people}` };
    return state;
  };
  return {
    get: vi.spyOn(api.boxOffice, 'get').mockImplementation(async () => state),
    entries: vi.spyOn(api.boxOffice, 'entries').mockImplementation(async (_t, _d, operations): Promise<BoxOfficeEntriesResultDto> => ({ boxOffice: apply(operations), rejected: [] })),
    stamp: vi.spyOn(api.boxOffice, 'stamp').mockImplementation(async () => ({ stamp: state.stamp })),
    close: vi.spyOn(api.boxOffice, 'close').mockImplementation(async () => (state = { ...state, status: 'Closed' })),
    get state() { return state; },
  };
}

let scope = effectScope();
function mount(t: BoxOfficeTarget = target) {
  scope = effectScope();
  return scope.run(() => useBoxOffice(t))!;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  scope.stop();
  vi.useRealTimers();
});

describe('taquilla en directo', () => {
  it('cada móvil tiene su identificador, el mismo para todas las taquillas', () => {
    const device = boxOfficeDevice();

    expect(device).toMatch(GUID);
    expect(boxOfficeDevice()).toBe(device);
    expect(newId()).not.toBe(newId());
  });

  it('carga la taquilla con el identificador del móvil', async () => {
    const api = server();
    const box = mount();
    await vi.advanceTimersByTimeAsync(0);

    expect(api.get).toHaveBeenCalledWith(target, boxOfficeDevice(), false);
    expect(box.loading.value).toBe(false);
    expect(box.box.value?.status).toBe('Open');
  });

  it('cada toque se ve al momento y sale junto con los seguidos', async () => {
    const api = server();
    const box = mount();
    await vi.advanceTimersByTimeAsync(0);

    box.tap('general');
    box.tap('general');
    box.tap(null);

    expect(box.pending.value).toBe(3);
    expect(box.box.value).toMatchObject({ people: 3, peopleMine: 3, revenueCents: 1_000, freeEntries: 1 });
    // Espera un momento por si llegan más toques seguidos...
    await vi.advanceTimersByTimeAsync(300);
    expect(api.entries).not.toHaveBeenCalled();
    // ... y los manda todos juntos.
    await vi.advanceTimersByTimeAsync(50);

    expect(api.entries).toHaveBeenCalledOnce();
    const [, device, operations] = api.entries.mock.calls[0]!;
    expect(device).toBe(boxOfficeDevice());
    expect(operations.map((o) => [o.kind, o.ticketId])).toEqual([['Enter', 'general'], ['Enter', 'general'], ['Enter', null]]);
    expect(operations.every((o) => GUID.test(o.id))).toBe(true);
    expect(box.pending.value).toBe(0);
    expect(box.box.value?.people).toBe(3);
  });

  it('con la taquilla sin abrir, un toque no hace nada', async () => {
    server({ status: 'NotOpened' });
    const box = mount();
    await vi.advanceTimersByTimeAsync(0);

    box.tap('general');

    expect(box.pending.value).toBe(0);
  });

  it('«Deshacer» antes de que salga: ni se manda', async () => {
    const api = server();
    const box = mount();
    await vi.advanceTimersByTimeAsync(0);

    box.tap('general');
    box.undo();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(api.entries).not.toHaveBeenCalled();
    expect(box.box.value?.people).toBe(0);
    expect(box.lastTap.value).toBeNull();
  });

  it('«Deshacer» de uno que ya salió manda su anulación', async () => {
    const api = server();
    const box = mount();
    await vi.advanceTimersByTimeAsync(0);
    box.tap('general');
    await vi.advanceTimersByTimeAsync(350);
    const sent = api.entries.mock.calls[0]![2][0]!;

    box.undo();
    expect(box.box.value?.people).toBe(0);
    await vi.advanceTimersByTimeAsync(350);

    expect(api.entries).toHaveBeenCalledTimes(2);
    expect(api.entries.mock.calls[1]![2]).toEqual([expect.objectContaining({ id: sent.id, kind: 'Undo', ticketId: 'general' })]);
    expect(api.state.people).toBe(0);
  });

  it('sin cobertura se quedan en la cola y salen al volver la conexión', async () => {
    const api = server();
    const box = mount();
    await vi.advanceTimersByTimeAsync(0);
    const answer = api.entries.getMockImplementation()!;
    api.entries.mockRejectedValue(new ApiError(0, { title: 'Sin conexión' }));

    box.tap('general');
    await vi.advanceTimersByTimeAsync(350);

    expect(box.offline.value).toBe(true);
    expect(box.pending.value).toBe(1);
    expect(box.box.value?.people).toBe(1);
    expect(JSON.parse(localStorage.getItem('tt.box-office.queue.club.match-1')!)).toHaveLength(1);

    // Reintenta solo, cada vez más espaciado...
    await vi.advanceTimersByTimeAsync(2_000);
    expect(api.entries).toHaveBeenCalledTimes(2);

    // ... y en cuanto el navegador dice que vuelve a haber conexión.
    api.entries.mockImplementation(answer);
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);

    expect(box.offline.value).toBe(false);
    expect(box.pending.value).toBe(0);
    expect(api.state.people).toBe(1);
    expect(localStorage.getItem('tt.box-office.queue.club.match-1')).toBeNull();
  });

  it('lo que quedó en la cola al recargar la página sale al abrirla', async () => {
    const api = server();
    const pending: BoxOfficeOperationInput = { id: newId(), kind: 'Enter', ticketId: 'general', at: '2026-12-12T15:10:00Z' };
    localStorage.setItem('tt.box-office.queue.club.match-1', JSON.stringify([pending, { id: 'no-es-un-guid', kind: 'Enter' }]));

    const box = mount();
    expect(box.pending.value).toBe(1);
    await vi.advanceTimersByTimeAsync(0);

    expect(api.entries).toHaveBeenCalledWith(target, boxOfficeDevice(), [pending]);
    expect(box.pending.value).toBe(0);
  });

  it('dice qué toques no se han guardado y por qué', async () => {
    const api = server();
    const box = mount();
    await vi.advanceTimersByTimeAsync(0);
    api.entries.mockImplementation(async (_t, _d, operations) => ({
      boxOffice: { ...api.state, status: 'Closed' },
      rejected: operations.map((o) => ({ id: o.id, code: 'attendance.box_office_closed' })),
    }));

    box.tap('general');
    box.tap('general');
    await vi.advanceTimersByTimeAsync(350);

    expect(box.notice.value).toBe('2 toques no se han guardado: la taquilla ya estaba cerrada. Si falta alguien, corrígela a mano.');
    expect(box.lastTap.value).toBeNull();
  });

  it('un enlace que ya no vale para todo', async () => {
    const api = server();
    api.get.mockRejectedValue(new ApiError(404, { detail: 'Este enlace de la puerta ya no vale.', code: 'attendance.door_link_invalid' }));
    const box = mount({ kind: 'door', token: 'abc123' });
    await vi.advanceTimersByTimeAsync(0);

    expect(box.fatal.value).toBe(true);
    expect(box.error.value).toBe('Este enlace de la puerta ya no vale.');
    expect(box.errorCode.value).toBe('attendance.door_link_invalid');
    box.tap('general');
    expect(box.pending.value).toBe(0);
  });

  it('mira la huella cada pocos segundos y solo recarga si cambió', async () => {
    const api = server();
    mount();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.get).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(api.stamp).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledTimes(1);

    // Otra puerta apunta una entrada: la huella cambia.
    api.stamp.mockResolvedValueOnce({ stamp: 'otra' });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('cerrar la taquilla manda antes lo pendiente', async () => {
    const api = server();
    const box = mount();
    await vi.advanceTimersByTimeAsync(0);

    box.tap('general');
    await expect(box.close()).resolves.toBe(true);

    expect(api.entries).toHaveBeenCalledOnce();
    expect(api.close).toHaveBeenCalledOnce();
    expect(api.entries.mock.invocationCallOrder[0]).toBeLessThan(api.close.mock.invocationCallOrder[0]!);
    expect(box.box.value?.status).toBe('Closed');
  });
});
