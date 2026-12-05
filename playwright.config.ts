import { defineConfig, devices } from '@playwright/test';

// Pruebas de punta a punta: la web compilada (vite build) en un navegador de verdad, con la API simulada en cada test
// (e2e/support/mockApi.ts). La web se construye con `--mode e2e` (.env.e2e): llama a api.e2e.test y media.e2e.test, que no
// existen, así que nada sale a una API de verdad aunque haya una arrancada en el equipo.
const PORT = 4173;
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]] : 'list',
  use: {
    baseURL,
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    // El service worker de la app atiende sus propias peticiones y el test no las vería: fuera.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Para usar un Chromium ya instalado (PW_CHROMIUM_PATH) en vez del que descarga `playwright install`.
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] } },
    // La taquilla de la puerta se usa en el móvil.
    { name: 'movil', use: { ...devices['Pixel 7'] }, testMatch: /taquilla/ },
  ],
  // Sin E2E_BASE_URL, construye la web y la sirve con vite preview (en local reutiliza la que ya esté arrancada).
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `pnpm exec vite build --mode e2e --outDir dist-e2e && pnpm exec vite preview --mode e2e --outDir dist-e2e --port ${PORT} --strictPort`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
});
