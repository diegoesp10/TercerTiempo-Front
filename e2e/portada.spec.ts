import { expect, test } from '@playwright/test';
import { mockApi } from './support/mockApi';

test.describe('sin cuenta', () => {
  test('la portada se pinta y ofrece entrar y darse de alta', async ({ page }) => {
    await mockApi(page);

    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toContainText('del vestuario a la taquilla');
    await expect(page.getByRole('link', { name: 'Entrar' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Darme de alta' }).first()).toBeVisible();
  });

  test('una página que pide sesión lleva a «Entrar» y recuerda adónde iba', async ({ page }) => {
    await mockApi(page);

    await page.goto('/mis-pases');

    await expect(page).toHaveURL(/\/login\?redirect=(\/|%2F)mis-pases$/);
    await expect(page.getByLabel('Email')).toBeVisible();
  });

  test('una dirección que no existe enseña la página de «no encontrado»', async ({ page }) => {
    await mockApi(page);

    await page.goto('/esto-no-existe');

    await expect(page.getByText(/no existe|no encontrad/i).first()).toBeVisible();
  });
});
