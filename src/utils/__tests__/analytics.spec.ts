import { flushPromises } from '@vue/test-utils';
import { defineComponent, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { describe, expect, it, vi } from 'vitest';
import { ANALYTICS_VISITOR_KEY, useConsentStore } from '@/stores/consent';
import { flush, installAnalytics } from '@/utils/analytics';

const Page = defineComponent({ render: () => null });

async function setup(analytics: boolean) {
  const consent = useConsentStore();
  consent.policy = { version: '2026-11', updatedAt: '2026-11-01', cookies: [] };
  consent.saved = { visitorId: 'consent-1', version: '2026-11', analytics, at: new Date().toISOString() };
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: Page }, { path: '/ligas', name: 'leagues', component: Page }] });
  const sent = vi.fn((_url: string, _init: RequestInit) => Promise.resolve(new Response(null, { status: 204 })));
  vi.stubGlobal('fetch', sent);
  installAnalytics(router);
  await router.push('/');
  return { consent, router, sent };
}

const eventsOf = (sent: ReturnType<typeof vi.fn>) =>
  sent.mock.calls.flatMap(([, init]) => (JSON.parse((init as RequestInit).body as string) as { events: { type: string; path: string }[] }).events);

describe('analítica propia', () => {
  it('sin permiso no escucha ni manda nada, ni crea identificadores', async () => {
    const { router, sent } = await setup(false);

    await router.push('/ligas');
    document.body.innerHTML = '<button>Ver liga</button>';
    document.querySelector('button')!.click();
    await flush();

    expect(sent).not.toHaveBeenCalled();
    expect(localStorage.getItem(ANALYTICS_VISITOR_KEY)).toBeNull();
  });

  it('con permiso cuenta páginas y clics y los manda con el consentimiento', async () => {
    const { router, sent } = await setup(true);

    await router.push('/ligas');
    document.body.innerHTML = '<button>Ver liga</button>';
    document.querySelector('button')!.click();
    await flush();

    expect(sent).toHaveBeenCalledOnce();
    expect(sent.mock.calls[0]![0]).toMatch(/\/api\/analytics\/events$/);
    expect(JSON.parse(sent.mock.calls[0]![1].body as string).consentId).toBe('consent-1');
    expect(eventsOf(sent).map((e) => `${e.type} ${e.path}`)).toEqual(['PageView /', 'PageView /ligas', 'Click /ligas']);
  });

  it('al aceptar empieza a contar desde la página en la que se está', async () => {
    const { consent, router, sent } = await setup(false);
    await router.push('/ligas');

    consent.saved = { ...consent.saved!, analytics: true };
    await nextTick();
    await flush();

    expect(eventsOf(sent).map((e) => `${e.type} ${e.path}`)).toEqual(['PageView /ligas']);
  });

  it('al retirar el permiso se descarta lo pendiente y deja de escuchar', async () => {
    const { consent, router, sent } = await setup(true);
    await router.push('/ligas');

    consent.saved = { ...consent.saved!, analytics: false };
    await nextTick();
    await router.push('/');
    document.body.innerHTML = '<button>Ver liga</button>';
    document.querySelector('button')!.click();
    await flush();
    await flushPromises();

    expect(sent).not.toHaveBeenCalled();
  });
});
