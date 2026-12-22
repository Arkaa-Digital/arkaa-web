import { expect, test } from '@playwright/test';
import { openAdmin } from './admin-nav';
import { mockKeycloak } from './keycloak-mock';

test('overrides a number setting for a facility and rejects an out-of-range value', async ({
  page,
}) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await openAdmin(page, 'Settings');
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Billing', level: 2 })).toBeVisible();

  const discount = page.getByRole('spinbutton', { name: 'Discount without approval (%)' });
  await expect(discount).toHaveValue('8');
  await expect(page.getByText('Set for the whole hospital').first()).toBeVisible();
  await page.getByLabel('Applies to').selectOption({ label: 'City Clinic' });
  await expect(discount).toHaveValue('5');
  await page.getByLabel('Applies to').selectOption({ label: 'Main Hospital' });
  await discount.fill('6');
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await save.click();
  await expect(page.getByRole('status').filter({ hasText: 'Setting saved' })).toBeVisible();
  await expect(page.getByText('Set for Main Hospital')).toBeVisible();

  await discount.fill('150');
  await save.click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Enter a number from 0 to 100' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByLabel('Applies to').selectOption({ label: 'Whole hospital' });
  await page.getByRole('switch', { name: 'Prices include tax' }).click();
  await save.click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Saved as pending: needs a second approver' }),
  ).toBeVisible();
  await expect(page.getByText(/waiting for approval: Yes/)).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Prices include tax' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
});

test('the Configuration Centre is not reachable without the settings permission', async ({
  page,
}) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/admin/settings');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Not available yet' })).toBeVisible();
});

/** Same tolerance as the catalog baselines: font anti-aliasing differs slightly between hosts. */
const SHOT = { animations: 'disabled', maxDiffPixelRatio: 0.02 } as const;

for (const [width, height] of [
  [1440, 900],
  [768, 900],
  [390, 844],
] as const) {
  test(`settings visual baseline at ${width} px (DOC-007 05)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockKeycloak(page, 'tenant-admin');
    await page.goto('/admin/settings');
    await page.getByRole('button', { name: 'Main Hospital' }).click();
    await expect(page.getByRole('switch', { name: 'Prices include tax' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`settings-${width}.png`, SHOT);
  });
}
