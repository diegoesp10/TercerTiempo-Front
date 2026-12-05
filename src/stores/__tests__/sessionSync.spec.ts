import { createPinia, setActivePinia } from 'pinia';
import { defineComponent, nextTick } from 'vue';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { useAdminSessionStore } from '@/stores/adminSession';
import { TOKEN_KEY, useAuthStore } from '@/stores/auth';
import { installSessionSync, markActiveSession } from '@/stores/sessionSync';
import { fakeJwt, storeSession } from '@/test/factories';

const Page = defineComponent({ render: () => null });

function testRouter(): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Page },
      { path: '/login', name: 'login', component: Page },
      { path: '/jobs', name: 'jobs', component: Page },
      { path: '/mis-pases', name: 'my-passes', component: Page, meta: { requiresAuth: true } },
      { path: '/plantillas/:squadId', name: 'squad', component: Page, meta: { internal: true } },
    ],
  });
}

const adminSession = () => ({ token: 'admin', userName: 'diego', expiresAt: new Date(Date.now() + 3_600_000).toISOString() });

beforeEach(() => {
  setActivePinia(createPinia());
});

describe('una sola sesión por navegador', () => {
  it('si la sesión termina en una página privada, se va a «Entrar» y vuelve a ella', async () => {
    storeSession();
    const router = testRouter();
    await router.push('/mis-pases');
    installSessionSync(router);

    useAuthStore().expire();
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'));

    expect(router.currentRoute.value.query.redirect).toBe('/mis-pases');
  });

  it('si termina en una página pública, se sigue como visitante', async () => {
    storeSession();
    const router = testRouter();
    await router.push('/');
    installSessionSync(router);
    const auth = useAuthStore();

    auth.expire();
    await nextTick();

    expect(router.currentRoute.value.name).toBe('home');
    expect(auth.ending).toBe(false);
  });

  it('entrar con una cuenta en otra pestaña cierra aquí la del administrador', async () => {
    const admin = useAdminSessionStore();
    admin.session = adminSession();
    installSessionSync(testRouter());

    window.dispatchEvent(new StorageEvent('storage', { key: 'tt.active-session', newValue: `user:${Date.now()}` }));

    expect(admin.isActive).toBe(false);
  });

  it('lo que cambia otra pestaña en la sesión se recoge aquí', async () => {
    installSessionSync(testRouter());
    const auth = useAuthStore();
    const token = fakeJwt();
    localStorage.setItem(TOKEN_KEY, token);

    window.dispatchEvent(new StorageEvent('storage', { key: TOKEN_KEY, newValue: token }));

    expect(auth.token).toBe(token);
  });

  it('si arrastra las dos sesiones, manda la última que entró', () => {
    storeSession();
    vi.spyOn(api.auth, 'logout').mockResolvedValue(undefined);
    const admin = useAdminSessionStore();
    admin.session = adminSession();
    markActiveSession('admin');

    installSessionSync(testRouter());

    expect(useAuthStore().isAuthenticated).toBe(false);
    expect(admin.isActive).toBe(true);
  });

  it('al terminar la del administrador en una página privada, vuelve a su página', async () => {
    const admin = useAdminSessionStore();
    admin.session = adminSession();
    const router = testRouter();
    await router.push('/mis-pases');
    installSessionSync(router);

    admin.end();
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('jobs'));
  });
});
