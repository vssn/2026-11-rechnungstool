// Browsertests (Playwright) für die Basisfunktionen von Daftar.
// Laufen gegen den Produktions-Build (vite build + vite preview), jeder Test in einem frischen,
// leeren Browserprofil (eigener localStorage / eigene IndexedDB).
//
//   npm run test:e2e          – mit dem Playwright-Chromium (einmalig: npx playwright install chromium)
//   npm run test:e2e:edge     – mit installiertem Microsoft Edge (kein Download nötig)
//   npm run test:e2e:chrome   – mit installiertem Google Chrome
import { defineConfig, devices } from '@playwright/test';

const PORT = 4180;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  // Nicht zu viele Browser gleichzeitig: Hintergrundfenster werden sonst gedrosselt (Timer, Animationen)
  workers: process.env.CI ? 2 : 4,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    acceptDownloads: true,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1400, height: 900 },
        channel: process.env.PW_CHANNEL || undefined,
      },
    },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
