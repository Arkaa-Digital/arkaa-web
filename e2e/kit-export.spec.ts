import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { expectAccessible, readyForBaseline, shot } from './visual';

/** WEB-036: the Export menu on a synthetic list of 1,234 wards. */
async function openExport(page: Page) {
  await page.goto('/kit/export');
  await expect(page.getByRole('heading', { name: 'Export', exact: true })).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.classList.remove('arkaa-comfortable', 'arkaa-dark');
    document.documentElement.classList.add('arkaa-compact');
  });
  await readyForBaseline(page);
}

const registered = (page: Page) => page.getByTestId('registered');

test('all matching rows as Excel holds 1,234 rows in the visible columns, registered once (AC 1)', async ({
  page,
}) => {
  await openExport(page);
  await page.getByRole('button', { name: 'Export' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'All matching rows (1,234) as Excel (.xlsx)' }).click();
  const progress = page.getByRole('dialog', { name: 'Exporting' });
  await expect(progress).toBeVisible();
  await expect(progress.getByRole('progressbar', { name: 'Export progress' })).toBeVisible();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^wards-\d{2}-\d{2}-\d{4}\.xlsx$/);
  const sheet = strFromU8(
    unzipSync(readFileSync(await download.path()))['xl/worksheets/sheet1.xml'],
  );
  expect(sheet.match(/<row /g)).toHaveLength(1 + 1234);
  expect(sheet).toContain('<t>Code</t>');
  expect(sheet).toContain('<t>Opened on</t>');
  expect(sheet).toContain('<t>01-01-2026</t>');
  await expect(progress).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: 'Exported 1,234 rows' })).toBeVisible();
  await expect(registered(page)).toHaveText('Exports registered: 1');
});

test('Cancel during the export downloads nothing and posts nothing more (AC 2)', async ({
  page,
}) => {
  await openExport(page);
  let downloads = 0;
  page.on('download', () => downloads++);
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: 'All matching rows (1,234) as CSV' }).click();
  const progress = page.getByRole('dialog', { name: 'Exporting' });
  await expect(progress).toContainText('of 1,234 rows');
  await progress.getByRole('button', { name: 'Cancel' }).click();
  await expect(progress).toBeHidden();
  await expect(page.getByText('Export cancelled. Nothing was downloaded.')).toBeVisible();
  await page.waitForTimeout(1500);
  expect(downloads).toBe(0);
  // The one registration made before the first row was fetched (standard 04 §7).
  await expect(registered(page)).toHaveText('Exports registered: 1');
});

test('the current page as CSV is formatted as on screen with formulas neutralised', async ({
  page,
}) => {
  await openExport(page);
  await page.getByRole('button', { name: 'Export' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Current page as CSV' }).click();
  const text = readFileSync(await (await downloading).path(), 'utf8');
  const lines = text.trim().split('\r\n');
  expect(lines).toHaveLength(51);
  expect(lines[0]).toBe('Code,Ward,Beds,Opened on');
  expect(lines[1]).toBe("W-0001,'=Ward with a formula-like name,10,01-01-2026");
  await expect(registered(page)).toHaveText('Exports registered: 1');
});

test('without the export permission no Export control is shown (AC 3)', async ({ page }) => {
  await openExport(page);
  await expect(page.getByRole('button', { name: 'Export' })).toBeVisible();
  await page.getByRole('switch', { name: 'Export permission' }).click();
  await expect(page.getByRole('button', { name: 'Export' })).toHaveCount(0);
});

test('the export page and its menu have no serious accessibility violations', async ({ page }) => {
  await openExport(page);
  await page.getByRole('button', { name: 'Export' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await expectAccessible(page);
});

for (const width of [1440, 768, 390]) {
  test(`export menu baseline at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openExport(page);
    await page.getByRole('button', { name: 'Export' }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page).toHaveScreenshot(`export-menu-${width}.png`, shot(page));
  });
}
