import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { ApiError } from '@/api/http';
import { useAlertsStore } from '@/stores/alerts';
import { useAuthStore } from '@/stores/auth';
import { storeSession } from '@/test/factories';
import type { AlertDto, ClubAlertsDto } from '@/types/api';

const alert = (id: string, overrides: Partial<AlertDto> = {}): AlertDto => ({
  id,
  kind: 'MatchCallUp',
  title: `Aviso ${id}`,
  message: 'Tienes una convocatoria nueva',
  link: null,
  dueOn: null,
  createdAt: '2026-12-05T10:00:00Z',
  seen: false,
  read: false,
  resolved: false,
  ...overrides,
});

const bell = (alerts: AlertDto[], stamp = 'huella-1'): ClubAlertsDto => ({ unread: alerts.filter((a) => !a.seen && !a.resolved).length, alerts, stamp });

beforeEach(() => {
  setActivePinia(createPinia());
});

describe('avisos de la campanita', () => {
  it('sin sesión no pide nada', async () => {
    const mine = vi.spyOn(api.alerts, 'mine');
    const alerts = useAlertsStore();

    await alerts.load();

    expect(mine).not.toHaveBeenCalled();
    expect(alerts.unread).toBe(0);
  });

  it('con sesión los carga y separa los nuevos de los anteriores', async () => {
    storeSession();
    vi.spyOn(api.alerts, 'mine').mockResolvedValue(bell([alert('a'), alert('b', { seen: true }), alert('c', { resolved: true })]));
    const alerts = useAlertsStore();

    await vi.waitFor(() => expect(alerts.alerts).toHaveLength(3));

    expect(alerts.unread).toBe(1);
    expect(alerts.fresh.map((a) => a.id)).toEqual(['a']);
    expect(alerts.earlier.map((a) => a.id)).toEqual(['b', 'c']);
  });

  it('al verlos, el número baja al momento aunque el servidor tarde o falle', async () => {
    storeSession();
    vi.spyOn(api.alerts, 'mine').mockResolvedValue(bell([alert('a'), alert('b')]));
    const seen = vi.spyOn(api.alerts, 'seen').mockRejectedValue(new ApiError(0, {}));
    const alerts = useAlertsStore();
    await vi.waitFor(() => expect(alerts.unread).toBe(2));

    const marking = alerts.markSeen(['a']);
    expect(alerts.unread).toBe(1);
    expect(alerts.fresh.map((a) => a.id)).toEqual(['b']);
    await marking;

    expect(seen).toHaveBeenCalledWith(['a']);
    expect(alerts.unread).toBe(1);
  });

  it('solo vuelve a pedirlos si el latido trae otra huella', async () => {
    storeSession();
    const mine = vi.spyOn(api.alerts, 'mine').mockResolvedValue(bell([alert('a')], 'huella-1'));
    const alerts = useAlertsStore();
    await vi.waitFor(() => expect(alerts.loading).toBe(false));
    await vi.waitFor(() => expect(mine).toHaveBeenCalledTimes(1));

    alerts.checkStamp('huella-1');
    alerts.checkStamp(undefined);
    expect(mine).toHaveBeenCalledTimes(1);

    alerts.checkStamp('huella-2');
    expect(mine).toHaveBeenCalledTimes(2);
  });

  it('al salir se olvidan', async () => {
    storeSession();
    vi.spyOn(api.alerts, 'mine').mockResolvedValue(bell([alert('a')]));
    vi.spyOn(api.auth, 'logout').mockResolvedValue(undefined);
    const alerts = useAlertsStore();
    await vi.waitFor(() => expect(alerts.alerts).toHaveLength(1));

    useAuthStore().logout();
    await nextTick();

    expect(alerts.alerts).toEqual([]);
  });

  it('marcar como leídos se queda con lo que devuelve la API', async () => {
    storeSession();
    vi.spyOn(api.alerts, 'mine').mockResolvedValue(bell([alert('a')]));
    vi.spyOn(api.alerts, 'readAll').mockResolvedValue(bell([alert('a', { seen: true, read: true })], 'huella-2'));
    const alerts = useAlertsStore();
    await vi.waitFor(() => expect(alerts.alerts).toHaveLength(1));

    await alerts.markAllRead();

    expect(alerts.unread).toBe(0);
    expect(alerts.earlier).toHaveLength(1);
  });
});
