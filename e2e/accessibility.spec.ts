import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { SCREENS, stubApi } from './support';

/** axe (WCAG 2.0 and 2.1, levels A and AA) on every screen, in the dark and the light theme. */
for (const theme of ['midnight', 'light'] as const) {
  for (const screen of SCREENS) {
    test(`${screen} passes the accessibility check (${theme})`, async ({ page }) => {
      await stubApi(page);
      await page.addInitScript((name) => localStorage.setItem('studytrack.theme', name), theme);
      await page.goto(screen);
      await expect(page.locator('#main-content h1').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(result.violations.map((found) => `${found.id}: ${found.nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([]);
    });
  }
}
