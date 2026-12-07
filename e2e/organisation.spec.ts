import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('adds a facility and rejects a duplicate code', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Organisation' })
    .click();
  await expect(page.getByRole('heading', { name: 'Organisation', level: 1 })).toBeVisible();
  const facilities = page.getByRole('table', { name: 'Facilities' });
  await expect(facilities.getByRole('row', { name: /City Clinic/ })).toBeVisible();

  await page.getByRole('button', { name: 'Add facility' }).click();
  await page.getByLabel('Facility code').fill('east');
  await page.getByLabel('Facility name').fill('East Clinic');
  await page.getByLabel('State code').fill('29');
  await page.getByLabel('Facility GSTIN (optional)').fill('BAD');
  await page.getByRole('button', { name: 'Save facility' }).click();
  await expect(page.getByRole('dialog').getByText('Enter a 15-character GSTIN')).toBeVisible();
  await page.getByLabel('Facility GSTIN (optional)').fill('00AAAAA0000A1Z0');
  await page.getByRole('button', { name: 'Save facility' }).click();
  await expect(page.getByRole('status')).toHaveText('Facility saved.');
  await expect(facilities.getByRole('row', { name: /EAST/ })).toContainText('00AAAAA0000A1Z0');

  await page.getByRole('button', { name: 'Add facility' }).click();
  await page.getByLabel('Facility code').fill('main');
  await page.getByLabel('Facility name').fill('Second Main');
  await page.getByLabel('State code').fill('29');
  await page.getByRole('button', { name: 'Save facility' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText(
    'This facility code is already used in the tenant',
  );
});

test('a deactivated facility stays listed as inactive', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/organisation');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  const row = page
    .getByRole('table', { name: 'Facilities' })
    .getByRole('row', { name: /City Clinic/ });
  await row.getByRole('button', { name: 'Deactivate' }).click();
  await expect(row).toContainText('Inactive from');
  await expect(row.getByRole('button', { name: 'Deactivate' })).toHaveCount(0);
});

test('Organisation is not reachable without the organisation permission', async ({ page }) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/admin/organisation');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Not available yet' })).toBeVisible();
});
