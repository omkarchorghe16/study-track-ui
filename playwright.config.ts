import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests: the real app with every backend call answered by the test (e2e/support.ts), so no database, API or
 * AI key is needed. Run: npm run e2e (first time: npx playwright install chromium).
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4300', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npx ng serve --port 4300',
    url: 'http://localhost:4300',
    reuseExistingServer: !process.env['CI'],
    timeout: 240_000,
  },
});
