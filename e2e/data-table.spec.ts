import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('searches, filters and loads more with a cursor', async ({ page }) => {
  await page.goto('/ui');
  const table = page.getByRole('table', { name: 'Example patients' });
  const rows = table.locator('tbody tr');
  await expect(rows).toHaveCount(20);
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(rows).toHaveCount(40);
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(rows).toHaveCount(45);
  await expect(page.getByRole('button', { name: 'Load more' })).toBeHidden();

  await page.getByLabel('Search by').selectOption({ label: 'UHID' });
  await page.getByLabel('Search', { exact: true }).fill('U-0007');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Test Patient 07');

  await page.getByLabel('Search', { exact: true }).fill('');
  await page.getByLabel('Gender').selectOption({ label: 'Female' });
  await expect(rows).toHaveCount(20);
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(rows).toHaveCount(22);
});

test('selects rows by keyboard and exports them', async ({ page }) => {
  await page.goto('/ui');
  const rows = page.getByRole('table', { name: 'Example patients' }).locator('tbody tr');
  await expect(rows).toHaveCount(20);
  await rows.first().focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await expect(page.getByText('20 loaded, more available · 2 selected')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('table-opened')).toHaveText('Opened U-0002');

  const csv = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const file = await csv;
  expect(file.suggestedFilename()).toBe('patients.csv');
  const text = readFileSync(await file.path(), 'utf8');
  expect(text.charCodeAt(0)).toBe(0xfeff);
  expect(text.trim().split('\r\n')).toEqual([
    'UHID,Name,Mobile,Gender,Due (₹)',
    'U-0001,Test Patient 01,9000000001,M,0',
    'U-0002,Test Patient 02,9000000002,F,125.5',
  ]);

  const xlsx = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export XLSX' }).click();
  expect((await xlsx).suggestedFilename()).toBe('patients.xlsx');

  await page.keyboard.press('/');
  await expect(page.getByLabel('Search', { exact: true })).toBeFocused();
});

test('a new search keeps one row reachable with Tab', async ({ page }) => {
  await page.goto('/ui');
  const rows = page.getByRole('table', { name: 'Example patients' }).locator('tbody tr');
  await expect(rows).toHaveCount(20);
  await rows.first().focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowDown');
  await expect(rows.nth(5)).toBeFocused();

  await page.getByLabel('Search by').selectOption({ label: 'UHID' });
  await page.getByLabel('Search', { exact: true }).fill('U-0007');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('tabindex', '0');
});
