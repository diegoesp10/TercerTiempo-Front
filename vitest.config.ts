import { configDefaults, defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

// Las fechas se leen en hora de España, como las ve quien usa la app, sea cual sea la zona del equipo o de la CI: los
// textos «hoy a las 17:30» o «sábado, 17 de octubre» salen igual en todas partes.
process.env.TZ = 'Europe/Madrid';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      // happy-dom: el DOM que necesitan los componentes, los stores (localStorage) y la capa del API (fetch, FormData).
      environment: 'happy-dom',
      include: ['src/**/__tests__/**/*.spec.ts'],
      exclude: [...configDefaults.exclude, 'e2e/**'],
      setupFiles: ['src/test/setup.ts'],
      // Cada test empieza limpio: sin espías ni globales de otro.
      restoreMocks: true,
      unstubGlobals: true,
      unstubEnvs: true,
      coverage: {
        // En la CI (CI=true), cada pasada deja la cobertura en coverage/, que el workflow guarda; en local, con
        // `pnpm test:coverage`.
        enabled: !!process.env.CI,
        provider: 'v8',
        include: ['src/**/*.{ts,vue}'],
        exclude: ['src/**/__tests__/**', 'src/test/**', 'src/types/**', 'src/**/*.d.ts', 'src/main.ts', 'src/icons.ts'],
        reporter: ['text-summary', 'html', 'lcov'],
        reportsDirectory: 'coverage',
      },
    },
  }),
);
