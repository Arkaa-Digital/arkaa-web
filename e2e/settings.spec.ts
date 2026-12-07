import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('overrides a number setting for a facility and rejects an out-of-range value', async ({
  page,
}) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Settings' })
    .click();
  await expect(page.getByRole('heading', { name: 'Configuration Centre' })).toBeVisible();

  await page.getByLabel('Search settings').fill('discount');
  await page.getByRole('button', { name: /Discount without approval/ }).click();
  const values = page.getByRole('table', { name: 'Values by level' });
  await expect(values.getByRole('row', { name: /City Clinic/ })).toContainText('5');

  await page.getByLabel('Level', { exact: true }).selectOption('facility');
  await expect(page.getByText('Effective here: 8 (from tenant)')).toBeVisible();
  await page.getByLabel('New value').fill('6');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
  await expect(page.getByText('Effective here: 6 (from facility Main Hospital)')).toBeVisible();

  await page.getByLabel('New value').fill('150');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toHaveText('Enter a number from 0 to 100');
  await expect(values.getByRole('row', { name: /Main Hospital/ })).toContainText('6');

  await page.getByLabel('Search settings').fill('tax');
  await page.getByRole('button', { name: /Prices include tax/ }).click();
  await expect(page.getByText('Needs a second approver')).toBeVisible();
  await page.getByLabel('New value').selectOption('true');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved as pending: needs a second approver.')).toBeVisible();
  await expect(page.getByText('Effective here: No (from platform default)')).toBeVisible();
});

test('the Configuration Centre is not reachable without the settings permission', async ({
  page,
}) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/admin/settings');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Not available yet' })).toBeVisible();
});
