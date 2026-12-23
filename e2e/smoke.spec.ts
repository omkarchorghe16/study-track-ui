import { expect, test } from '@playwright/test';
import { SCREENS, collectErrors, stubApi } from './support';

/** Every screen opens in a real browser without a script or console error. A new screen goes in SCREENS. */
for (const screen of SCREENS) {
  test(`${screen} opens`, async ({ page }) => {
    const unknown = await stubApi(page);
    const errors = collectErrors(page);
    await page.goto(screen);
    await expect(page.locator('#main-content h1').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('.load-error')).toHaveCount(0);
    expect(unknown).toEqual([]);
    expect(errors).toEqual([]);
  });
}
