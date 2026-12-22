import { expect, test } from '@playwright/test';
import { openAdmin } from './admin-nav';
import { mockKeycloak } from './keycloak-mock';

test('adds a facility and rejects a duplicate code', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await openAdmin(page, 'Organisation');
  await expect(page.getByRole('heading', { name: 'Organisation', level: 1 })).toBeVisible();
  const facilities = page.getByRole('table', { name: 'Facilities' });
  await expect(facilities.getByRole('row', { name: /City Clinic/ })).toBeVisible();

  await page.getByRole('button', { name: 'Add facility' }).click();
  const drawer = page.getByRole('dialog', { name: 'Add facility' });
  await drawer.getByLabel('Facility code').fill('east');
  await drawer.getByLabel('Facility name').fill('East Clinic');
  await drawer.getByLabel('State code').fill('29');
  await drawer.getByLabel('Facility GSTIN').fill('BAD');
  await drawer.getByRole('button', { name: 'Add facility' }).click();
  await expect(drawer.getByText('Enter a 15-character GSTIN')).toBeVisible();
  await drawer.getByLabel('Facility GSTIN').fill('00AAAAA0000A1Z0');
  await drawer.getByRole('button', { name: 'Add facility' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'East Clinic saved' })).toBeVisible();
  await expect(facilities.getByRole('row', { name: /East Clinic/ })).toContainText('EAST');

  await page.getByRole('button', { name: 'Add facility' }).click();
  await drawer.getByLabel('Facility code').fill('main');
  await drawer.getByLabel('Facility name').fill('Second Main');
  await drawer.getByLabel('State code').fill('29');
  await drawer.getByRole('button', { name: 'Add facility' }).click();
  await expect(drawer.getByRole('alert').last()).toHaveText(
    'This facility code is already used in the hospital',
  );
});

test('saves the hospital profile from the sticky save bar and keeps rule messages', async ({
  page,
}) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/organisation');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await expect(save.first()).toBeDisabled();
  await page.getByLabel('Mobile').fill('12');
  await save.last().click();
  await expect(page.getByText('Enter a 10-digit mobile number')).toBeVisible();
  await page.getByLabel('Mobile').fill('9800000001');
  await save.last().click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Hospital profile saved' }),
  ).toBeVisible();
  await expect(save.first()).toBeDisabled();
});

test('a deactivated facility stays listed as inactive', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/organisation');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  const row = page
    .getByRole('table', { name: 'Facilities' })
    .getByRole('row', { name: /City Clinic/ });
  await row.getByRole('button', { name: 'Actions for City Clinic' }).click();
  await page.getByRole('menuitem', { name: 'Deactivate' }).click();
  const confirm = page.getByRole('dialog', { name: 'Deactivate City Clinic?' });
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await confirm.getByRole('button', { name: 'Deactivate' }).click();
  await expect(row).toContainText(/Inactive|Active until/);
});

test('Organisation is not reachable without the organisation permission', async ({ page }) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/admin/organisation');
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
  test(`organisation visual baselines at ${width} px (DOC-007 03 and 03b)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockKeycloak(page, 'tenant-admin');
    await page.goto('/admin/organisation');
    await page.getByRole('button', { name: 'Main Hospital' }).click();
    await expect(page.getByRole('table', { name: 'Facilities' })).toContainText('City Clinic');
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`organisation-${width}.png`, SHOT);
    await page.getByRole('button', { name: 'Add facility' }).click();
    await expect(page.getByRole('dialog', { name: 'Add facility' })).toBeVisible();
    await expect(page).toHaveScreenshot(`organisation-add-facility-${width}.png`, SHOT);
  });
}
