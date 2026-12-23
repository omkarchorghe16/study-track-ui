import { expect, test } from '@playwright/test';
import { collectErrors, stubApi } from './support';

test.beforeEach(async ({ page }) => {
  await stubApi(page);
});

test('the main navigation moves between pages', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/dashboard');
  await page.getByRole('link', { name: 'Topics', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Topics' })).toBeVisible();
  await page.getByRole('link', { name: 'Catalog', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Catalog');
  expect(errors).toEqual([]);
});

test('the jump-to box opens a page from the keyboard', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/dashboard');
  await page.locator('body').press('ControlOrMeta+k');
  await page.getByRole('combobox').fill('Settings');
  await page.getByRole('combobox').press('Enter');
  await expect(page).toHaveURL(/\/settings$/);
  expect(errors).toEqual([]);
});

test('creating a topic closes the dialog', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/topics');
  await page
    .getByRole('button', { name: /new topic|create/i })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').first().fill('Another topic');
  await dialog.getByRole('button', { name: /save|create/i }).click();
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});

test('a pasted AI answer is imported from the admin page', async ({ page }) => {
  const errors = collectErrors(page);
  await page.route('**/api/v1/admin/catalog/questions/import', (route) =>
    route.fulfill({ json: { received: 1, added: 1, duplicates: 0, rejected: [] } }),
  );
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Question drafts' }).click();
  await page.getByLabel('Answer (JSON)').fill('[{"question":"x"}]');
  await page.getByRole('button', { name: 'Import as drafts' }).click();
  await expect(page.getByText('Added 1 of 1 as drafts')).toBeVisible();
  expect(errors).toEqual([]);
});
