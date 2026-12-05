import { expect, test } from '@playwright/test';
import { fakeJwt, mockApi } from './support/mockApi';

// Una cuenta de club recién dada de alta: entra sin verificar.
const club = (verifiedAt: string | null) => ({
  type: 'Club',
  player: null,
  coach: null,
  club: { id: '22222222-2222-4222-8222-222222222222', name: 'CD Vallobín', teams: [], appointments: [], availableFilials: [] },
  independent: false,
  verifiedAt,
});

test.describe('verificar la cuenta', () => {
  test('sin verificar lo avisa al entrar y en Ajustes manda el correo a la dirección de la cuenta', async ({ page }) => {
    let verifiedAt: string | null = null;
    const token = fakeJwt({ email: 'secretaria@vallobin.es' });
    const api = await mockApi(page, {
      'POST /api/auth/login': () => ({ accessToken: token, expiresAt: new Date(Date.now() + 900_000).toISOString(), account: club(verifiedAt) }),
      'GET /api/auth/me': () => club(verifiedAt),
      'POST /api/auth/verification': () => ({ email: 'secretaria@vallobin.es' }),
    });

    await page.goto('/login');
    await page.getByLabel('Email').fill('secretaria@vallobin.es');
    await page.getByLabel('Contraseña', { exact: true }).fill('Vallobín-2026!');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();

    // Al entrar, la banda de arriba lo avisa y dice a qué correo llegó.
    const banner = page.getByRole('status').filter({ hasText: 'Verifica tu cuenta:' });
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('secretaria@vallobin.es');

    // En Ajustes, la tarjeta en vez de la banda.
    await page.goto('/ajustes');
    const card = page.getByTestId('verify-account-card');
    await expect(card).toBeVisible();
    await expect(banner).toBeHidden();
    await expect(card).toContainText('Tu cuenta aún no está verificada');
    await expect(card).toContainText('Llega a secretaria@vallobin.es, el correo de tu cuenta.');
    await expect(page.getByText('Sin verificar', { exact: true })).toBeVisible();

    await card.getByRole('button', { name: 'Mandarme el correo' }).click();
    await expect(card).toContainText('Te lo hemos mandado a secretaria@vallobin.es');
    expect(api.callsTo('POST /api/auth/verification')).toHaveLength(1);
    await expect(card.getByRole('button', { name: 'Mandarlo otra vez' })).toBeVisible();

    // Abre el enlace en otra pestaña y vuelve: la tarjeta se va y «Cuenta» dice desde cuándo.
    verifiedAt = '2026-12-05T18:00:00Z';
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(card).toBeHidden();
    await expect(page.getByText('Verificada desde el')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Club verificado desde/ })).toBeVisible();
  });
});
