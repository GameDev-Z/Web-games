import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    channel: 'msedge',
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  // Обычные сценарии идут против production-сборки (vite build + preview),
  // а Debug Mode доступен только на dev-сервере (npm run dev) — его сценарии
  // запускаются отдельным проектом против Vite dev на порту 5173.
  projects: [
    {
      name: 'production',
      testIgnore: /debug\.spec\.ts/,
      use: { baseURL: 'http://127.0.0.1:4173' },
    },
    {
      name: 'dev',
      testMatch: /debug\.spec\.ts/,
      use: { baseURL: 'http://127.0.0.1:5173' },
    },
  ],
  webServer: [
    {
      command: 'npm run build && npm run preview',
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: 'npm run dev',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
