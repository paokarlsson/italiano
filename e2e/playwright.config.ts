import { defineConfig, devices } from '@playwright/test';

/**
 * E2E mot den publicerade appen — samma sida som läsarna får, inte ett lokalt bygge.
 *
 * Adressen kan pekas om med E2E_BASE_URL (till exempel en lokal `npx serve` av dist), men
 * den måste sluta med `/`: alla sidor i testerna anges relativt, `ova` och inte `/ova`.
 */
const BASE_URL = process.env['E2E_BASE_URL'] ?? 'https://paokarlsson.github.io/italiano/';

if (!BASE_URL.endsWith('/')) {
  throw new Error(`E2E_BASE_URL måste sluta med «/», fick ${BASE_URL}`);
}

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.e2e.ts',
  // Varje ny besökare hämtar ett trettiotal filer från appens delade server. En i taget
  // räcker och håller trafiken låg.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  outputDir: './test-results',
  reporter: [['list'], ['html', { open: 'never', outputFolder: './playwright-report' }]],
  globalSetup: './tests/global-setup.ts',
  globalTeardown: './tests/global-teardown.ts',
  use: {
    baseURL: BASE_URL,
    locale: 'sv-SE',
    timezoneId: 'Europe/Stockholm',
    // Service workern släpps inte in: den skulle kunna svara ur sin cache förbi spärren
    // mot servern, och den gör en körning beroende av den förra.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'pixel-7',
      use: { ...devices['Pixel 7'] },
    },
    {
      // Storleken på en iPhone SE (375 × 667) — i Chromium, inte Safari. Skärmytan och
      // tummen är det som prövas här, inte WebKit.
      name: 'iphone-se',
      use: { ...devices['iPhone SE (3rd gen)'], defaultBrowserType: 'chromium' },
    },
  ],
});
