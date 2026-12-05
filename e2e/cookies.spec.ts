import { expect, test, type Page } from '@playwright/test';
import { mockApi, reply, type ApiCall } from './support/mockApi';

// La política de cookies y el registro de la elección, como los da la API.
const policy = {
  version: '2026-11',
  updatedAt: '2026-11-01T00:00:00Z',
  cookies: [
    { id: 'c1', category: 'Necessary', storage: 'Cookie', provider: 'Atilen', purpose: 'Renovar tu sesión', duration: '30 días', sortOrder: 1, requiresConsent: false },
    { id: 'c2', category: 'Analytics', storage: 'LocalStorage', provider: 'Atilen', purpose: 'Identificador anónimo de la analítica', duration: '13 meses', sortOrder: 2, requiresConsent: true },
  ],
};

const cookieHandlers = {
  'GET /api/cookies': () => policy,
  'POST /api/cookies/consent': (call: ApiCall) => {
    const body = call.body as { visitorId: string; action: string; analytics: boolean };
    return { visitorId: body.visitorId, action: body.action, analytics: body.analytics, policyVersion: policy.version, createdAt: new Date().toISOString() };
  },
  'POST /api/analytics/events': () => reply(204),
};

/** Lo que haría el navegador al esconder la pestaña: la analítica manda lo que tenga pendiente. */
async function hideTab(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

const consentCalls = (calls: ApiCall[]) => calls.filter((c) => c.method === 'POST' && c.path === '/api/cookies/consent');
const analyticsCalls = (calls: ApiCall[]) => calls.filter((c) => c.path === '/api/analytics/events');

test.describe('cookies', () => {
  test('el aviso sale al entrar y rechazar todo lo registra sin medir nada', async ({ page }) => {
    const api = await mockApi(page, cookieHandlers);
    await page.goto('/');

    const panel = page.getByRole('dialog', { name: 'Cookies en Atilen' });
    await expect(panel).toBeVisible();
    await panel.getByRole('button', { name: 'Rechazar todo' }).click();

    await expect(panel).toBeHidden();
    expect(consentCalls(api.calls).map((c) => c.body)).toEqual([expect.objectContaining({ action: 'RejectAll', analytics: false })]);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tt.consent') ?? 'null'))).toMatchObject({ version: '2026-11', analytics: false });

    await hideTab(page);
    expect(analyticsCalls(api.calls)).toHaveLength(0);

    // Elegido una vez, no vuelve a preguntar.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Cookies en Atilen' })).toBeHidden();
  });

  test('el pie lleva «Preferencias de cookies» con su interruptor y abre las preferencias por categorías', async ({ page }) => {
    const api = await mockApi(page, cookieHandlers);
    await page.addInitScript(() => {
      localStorage.setItem('tt.consent', JSON.stringify({ visitorId: 'visitante-e2e', version: '2026-11', analytics: false, at: new Date().toISOString() }));
    });
    await page.goto('/');

    const footer = page.getByRole('contentinfo');
    await expect(footer.getByRole('link', { name: 'Política de cookies' })).toHaveAttribute('href', '/cookies');
    const open = footer.getByRole('button', { name: 'Preferencias de cookies' });
    await expect(open.locator('svg')).toBeVisible();
    await open.click();

    const panel = page.getByRole('dialog', { name: 'Preferencias de cookies' });
    await expect(panel).toBeVisible();
    // Las preferencias son una ventana: el pie no les guarda sitio debajo.
    expect(await footer.evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom))).toBeLessThan(100);
    await expect(panel.getByRole('switch', { name: 'Necesarias' })).toBeChecked();
    await expect(panel.getByRole('switch', { name: 'Necesarias' })).toBeDisabled();
    await expect(panel.getByRole('switch', { name: 'Preferencias' })).toBeDisabled();
    const analytics = panel.getByRole('switch', { name: 'Analítica propia' });
    await expect(analytics).not.toBeChecked();

    await analytics.click();
    await expect(analytics).toBeChecked();
    await panel.getByRole('button', { name: 'Guardar preferencias' }).click();
    await expect(panel).toBeHidden();
    expect(consentCalls(api.calls).map((c) => c.body)).toEqual([{ visitorId: 'visitante-e2e', action: 'Custom', analytics: true }]);

    // Con la analítica aceptada se cuenta la página y, al esconder la pestaña, se manda.
    await hideTab(page);
    await expect.poll(() => analyticsCalls(api.calls).length).toBe(1);
    expect(analyticsCalls(api.calls)[0]!.body).toMatchObject({ consentId: 'visitante-e2e', events: [expect.objectContaining({ type: 'PageView', path: '/' })] });
  });

  test('con el teclado: Escape cierra las preferencias sin elegir y el foco vuelve al pie', async ({ page }) => {
    const api = await mockApi(page, cookieHandlers);
    await page.addInitScript(() => {
      localStorage.setItem('tt.consent', JSON.stringify({ visitorId: 'v', version: '2026-11', analytics: true, at: new Date().toISOString() }));
    });
    await page.goto('/');

    const open = page.getByRole('contentinfo').getByRole('button', { name: 'Preferencias de cookies' });
    await open.focus();
    await page.keyboard.press('Enter');
    const panel = page.getByRole('dialog', { name: 'Preferencias de cookies' });
    await expect(panel.getByRole('switch', { name: 'Analítica propia' })).toBeChecked();

    await page.keyboard.press('Escape');

    await expect(panel).toBeHidden();
    await expect(open).toBeFocused();
    expect(consentCalls(api.calls)).toHaveLength(0);
  });

  test('la política de cookies abre las mismas preferencias', async ({ page }) => {
    await mockApi(page, cookieHandlers);
    await page.goto('/cookies');

    await expect(page.getByRole('heading', { level: 1, name: 'Política de cookies' })).toBeVisible();
    // Sin elección aún, el aviso está a la vista; desde la página se va directo a las preferencias.
    await page.getByRole('main').getByRole('button', { name: 'Preferencias de cookies' }).click();
    const preferences = page.getByRole('dialog', { name: 'Preferencias de cookies' });
    await expect(preferences).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Cookies en Atilen' })).toBeHidden();
    // Cerrar sin elegir devuelve al aviso.
    await preferences.getByRole('button', { name: 'Cerrar' }).click();
    await expect(preferences).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Cookies en Atilen' })).toBeVisible();
  });
});
