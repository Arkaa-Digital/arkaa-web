import { expect, type Page, test } from '@playwright/test';
import { expectAccessible, readyForBaseline, shot } from './visual';

async function openSelector(page: Page) {
  await page.goto('/ui/patient-selector');
  await page.getByRole('button', { name: 'Select patient' }).click();
  return page.getByRole('dialog', { name: 'Select patient' });
}

test('finds a patient by name and selects them (PAT-S09)', async ({ page }) => {
  const dialog = await openSelector(page);
  await expect(dialog.getByText('Type a mobile number, UHID or name')).toBeVisible();
  await expect(dialog.getByRole('table')).toHaveCount(0);
  await dialog.getByLabel('Search patients').fill('Shaikh');
  const table = dialog.getByRole('table', { name: 'Matching patients' });
  await expect(table).toContainText('S/O Yusuf Shaikh');
  await expect(table).toContainText('99XXXXXX43');
  await expect(table).not.toContainText('9900000043');
  await expect(table).toContainText('₹ 450');
  await expect(dialog.getByText('1 patient matches "Shaikh" at Main Hospital.')).toBeVisible();
  const select = dialog.getByRole('button', { name: 'Select patient' });
  await expect(select).toBeDisabled();
  await table.getByRole('radio', { name: 'Select Imran Shaikh' }).check();
  await dialog.getByRole('button', { name: 'Select Imran Shaikh' }).click();
  await expect(page.getByRole('status')).toHaveText('Selected UHID 100322, Imran Shaikh');
});

test('matches the full mobile number or UHID only, and never restricted records', async ({
  page,
}) => {
  const dialog = await openSelector(page);
  const search = dialog.getByLabel('Search patients');
  await dialog.getByLabel('Search by').selectOption({ label: 'Mobile' });
  await search.fill('99000000');
  await expect(dialog.getByText('No patient matches "99000000"')).toBeVisible();
  await search.fill('9900000043');
  await expect(dialog.getByRole('table', { name: 'Matching patients' })).toContainText('100322');
  await dialog.getByLabel('Search by').selectOption({ label: 'UHID' });
  await search.fill('100200');
  await expect(dialog.getByText('No patient matches "100200"')).toBeVisible();
});

for (const [width, height] of [
  [1440, 900],
  [768, 900],
  [390, 844],
] as const) {
  test(`patient selector visual baseline at ${width} px (DOC-007 12e)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const dialog = await openSelector(page);
    await dialog.getByLabel('Search patients').fill('Shaikh');
    const table = dialog.getByRole('table', { name: 'Matching patients' });
    await table.getByRole('radio', { name: 'Select Imran Shaikh' }).check();
    await page.mouse.move(0, 0);
    await readyForBaseline(page);
    if (process.env.CI && width === 768)
      console.log(
        `SELSHOT:${(await page.screenshot({ animations: 'disabled' })).toString('base64')}`,
      );
    await expect(page).toHaveScreenshot(`patient-selector-${width}.png`, shot(page));
    await expectAccessible(page);
  });
}
