import { vi } from 'vitest';
import type { PushSettingsDto } from '@/types/api';

/**
 * Un navegador con notificaciones push de mentira (happy-dom no las tiene): service worker, PushManager y el permiso de
 * Notification. Tiene que estar puesto antes de cargar `stores/push`, que mira al cargarse si el navegador las tiene:
 * en cada test, con `await vi.hoisted(async () => (await import('@/test/fakePush')).installFakePush())`.
 */
export function installFakePush() {
  const state = {
    /** El permiso que tiene ahora la web. */
    permission: 'default' as NotificationPermission,
    /** Lo que se contesta al aviso de permiso del navegador. */
    answer: 'granted' as NotificationPermission,
    /** Lo que da `serviceWorkerRegistration()` (src/utils/serviceWorker.ts, simulado en cada test). */
    registration: null as ServiceWorkerRegistration | null,
  };
  Object.defineProperty(navigator, 'serviceWorker', { value: {}, configurable: true });
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  Object.defineProperty(globalThis, 'PushManager', { value: class {}, configurable: true });
  Object.defineProperty(globalThis, 'Notification', {
    configurable: true,
    value: class {
      static get permission() {
        return state.permission;
      }
      static async requestPermission() {
        state.permission = state.answer;
        return state.answer;
      }
    },
  });
  return state;
}

/** Una suscripción del servicio push del navegador. */
export function pushSubscription(endpoint = 'https://push.example/dispositivo-1') {
  return {
    endpoint,
    options: { applicationServerKey: null, userVisibleOnly: true },
    toJSON: () => ({ endpoint, keys: { p256dh: 'clave-p256dh', auth: 'secreto' } }),
    unsubscribe: vi.fn(async () => true),
  } as unknown as PushSubscription & { unsubscribe: ReturnType<typeof vi.fn> };
}

/** El registro del service worker: `subscribe` hace lo que diga cada test (tardar, fallar...). */
export function pushRegistration(subscribe: () => Promise<PushSubscription>, existing: PushSubscription | null = null) {
  let current = existing;
  const pushManager = {
    getSubscription: vi.fn(async () => current),
    subscribe: vi.fn(async () => {
      current = await subscribe();
      return current;
    }),
  };
  return { registration: { pushManager } as unknown as ServiceWorkerRegistration, pushManager };
}

export function pushSettings(overrides: Partial<PushSettingsDto> = {}): PushSettingsDto {
  return { available: true, publicKey: 'BCLAVE-publica_de-prueba', kinds: [], devices: [], ...overrides };
}
