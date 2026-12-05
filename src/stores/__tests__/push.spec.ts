import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watch } from 'vue';
import { api } from '@/api';
import { usePushStore, type PushStep } from '@/stores/push';
import { pushRegistration, pushSettings, pushSubscription } from '@/test/fakePush';
import { storeSession } from '@/test/factories';

const fake = await vi.hoisted(async () => (await import('@/test/fakePush')).installFakePush());
vi.mock('@/utils/serviceWorker', () => ({
  serviceWorkerRegistration: async () => fake.registration,
  isStandalone: () => false,
}));

const pushServiceError = () => new DOMException('Registration failed - push service error', 'AbortError');

/** La API de las notificaciones: apunta el dispositivo y dice que es de esta cuenta. */
function server() {
  const saved = pushSettings({ devices: [{ id: 'dispositivo-1', label: 'Edge en Windows', createdAt: '2026-12-05T10:00:00Z', lastPushAt: null }] });
  return {
    subscribe: vi.spyOn(api.push, 'subscribe').mockResolvedValue(saved),
    check: vi.spyOn(api.push, 'check').mockResolvedValue({ state: 'Mine', deviceId: 'dispositivo-1' }),
  };
}

/** El store con los ajustes ya cargados, como al pulsar el interruptor. */
function storeReady() {
  const push = usePushStore();
  push.settings = pushSettings();
  const steps: (PushStep | null)[] = [];
  watch(() => push.step, (step) => steps.push(step), { flush: 'sync' });
  return { push, steps };
}

beforeEach(() => {
  fake.permission = 'default';
  fake.answer = 'granted';
  fake.registration = null;
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
});

describe('activar las notificaciones', () => {
  it('dice cada paso mientras tanto y acaba activadas en este dispositivo', async () => {
    const account = server();
    const browser = pushRegistration(async () => pushSubscription());
    fake.registration = browser.registration;
    const { push, steps } = storeReady();

    await push.enable();

    expect(steps).toEqual(['permission', 'connecting', 'saving', null]);
    expect(push.status).toBe('on');
    expect(push.busy).toBe(false);
    expect(push.error).toBeNull();
    expect(push.deviceId).toBe('dispositivo-1');
    expect(account.subscribe).toHaveBeenCalledWith(expect.objectContaining({ endpoint: 'https://push.example/dispositivo-1', p256dh: 'clave-p256dh', auth: 'secreto' }));
  });

  it('con el permiso ya dado no espera al aviso del navegador: pasa directamente a conectar', async () => {
    server();
    fake.permission = 'granted';
    fake.registration = pushRegistration(async () => pushSubscription()).registration;
    const { push, steps } = storeReady();

    await push.enable();

    expect(steps).toEqual(['connecting', 'saving', null]);
    expect(push.status).toBe('on');
  });

  it('si no se dan permiso, no se suscribe y sale como bloqueadas', async () => {
    const account = server();
    fake.answer = 'denied';
    const browser = pushRegistration(async () => pushSubscription());
    fake.registration = browser.registration;
    const { push } = storeReady();

    await push.enable();

    expect(browser.pushManager.subscribe).not.toHaveBeenCalled();
    expect(account.subscribe).not.toHaveBeenCalled();
    expect(push.status).toBe('denied');
    expect(push.step).toBeNull();
  });

  it('un fallo pasajero del servicio del navegador se reintenta una vez sin que se note', async () => {
    vi.useFakeTimers();
    server();
    let calls = 0;
    const browser = pushRegistration(async () => {
      calls += 1;
      if (calls === 1) throw pushServiceError();
      return pushSubscription();
    });
    fake.registration = browser.registration;
    const { push } = storeReady();

    const enabling = push.enable();
    await vi.advanceTimersByTimeAsync(1_500);
    await enabling;

    expect(browser.pushManager.subscribe).toHaveBeenCalledTimes(2);
    expect(push.status).toBe('on');
    expect(push.error).toBeNull();
  });

  it('si el servicio del navegador falla dos veces, lo dice en castellano y se puede volver a intentar', async () => {
    vi.useFakeTimers();
    const account = server();
    const browser = pushRegistration(async () => {
      throw pushServiceError();
    });
    fake.registration = browser.registration;
    const { push } = storeReady();

    const enabling = push.enable();
    await vi.advanceTimersByTimeAsync(1_500);
    await enabling;

    expect(browser.pushManager.subscribe).toHaveBeenCalledTimes(2);
    expect(account.subscribe).not.toHaveBeenCalled();
    expect(push.error).toBe('El servicio de notificaciones del navegador no ha respondido. Vuelve a intentarlo dentro de un rato; si sigue igual, prueba con otro navegador.');
    expect(push.status).toBe('off');
    expect(push.busy).toBe(false);
    expect(push.step).toBeNull();
  });

  it('si el servicio del navegador no contesta, deja de esperar a los 30 s y quita la suscripción que llegue tarde', async () => {
    vi.useFakeTimers();
    const account = server();
    let arrive: (subscription: PushSubscription) => void = () => {};
    const late = pushSubscription('https://push.example/tarde');
    fake.registration = pushRegistration(() => new Promise<PushSubscription>((resolve) => (arrive = resolve))).registration;
    const { push } = storeReady();

    const enabling = push.enable();
    await vi.advanceTimersByTimeAsync(29_000);
    expect(push.step).toBe('connecting');
    await vi.advanceTimersByTimeAsync(1_000);
    await enabling;

    expect(push.error).toBe('El navegador está tardando demasiado en preparar las notificaciones. Comprueba la conexión y vuelve a intentarlo.');
    expect(push.busy).toBe(false);
    expect(push.step).toBeNull();
    expect(push.status).toBe('off');

    arrive(late);
    await vi.advanceTimersByTimeAsync(0);
    expect(late.unsubscribe).toHaveBeenCalled();
    expect(account.subscribe).not.toHaveBeenCalled();
  });

  it('si la API no contesta al apuntar el dispositivo, deja de esperar y lo dice', async () => {
    vi.useFakeTimers();
    vi.spyOn(api.push, 'subscribe').mockReturnValue(new Promise(() => {}));
    fake.registration = pushRegistration(async () => pushSubscription()).registration;
    const { push } = storeReady();

    const enabling = push.enable();
    await vi.advanceTimersByTimeAsync(30_000);
    await enabling;

    expect(push.error).toBe('El servidor no ha contestado a tiempo. Vuelve a intentarlo dentro de un rato.');
    expect(push.status).toBe('off');
    expect(push.step).toBeNull();
  });
});

describe('desactivar las notificaciones', () => {
  it('dice que se están desactivando y las quita aquí y en la cuenta', async () => {
    storeSession();
    const current = pushSubscription();
    fake.registration = pushRegistration(async () => current, current).registration;
    const unsubscribe = vi.spyOn(api.push, 'unsubscribe').mockResolvedValue(null);
    vi.spyOn(api.push, 'settings').mockResolvedValue(pushSettings());
    const { push, steps } = storeReady();
    push.subscription = current;

    await push.disable();

    expect(steps).toEqual(['disabling', null]);
    expect(current.unsubscribe).toHaveBeenCalled();
    expect(unsubscribe).toHaveBeenCalledWith({ endpoint: current.endpoint, auth: 'secreto' });
    expect(push.status).toBe('off');
  });
});

describe('al abrir los ajustes', () => {
  it('una suscripción de este navegador que la cuenta no tiene se quita: sale como desactivadas', async () => {
    storeSession();
    const orphan = pushSubscription();
    fake.permission = 'granted';
    fake.registration = pushRegistration(async () => orphan, orphan).registration;
    vi.spyOn(api.push, 'settings').mockResolvedValue(pushSettings());
    vi.spyOn(api.push, 'check').mockResolvedValue({ state: 'Unknown', deviceId: null });
    const push = usePushStore();

    await push.load();

    expect(orphan.unsubscribe).toHaveBeenCalled();
    expect(push.subscription).toBeNull();
    expect(push.status).toBe('off');
  });

  it('sin respuesta de la API se deja como está', async () => {
    storeSession();
    const current = pushSubscription();
    fake.permission = 'granted';
    fake.registration = pushRegistration(async () => current, current).registration;
    vi.spyOn(api.push, 'settings').mockResolvedValue(pushSettings());
    vi.spyOn(api.push, 'check').mockRejectedValue(new TypeError('Sin conexión'));
    const push = usePushStore();

    await push.load();

    expect(current.unsubscribe).not.toHaveBeenCalled();
    expect(push.status).toBe('on');
  });
});
