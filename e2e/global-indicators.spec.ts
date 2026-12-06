import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('adds a Global Indicator value and rejects a duplicate code', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Masters' })
    .click();
  await expect(page.getByRole('heading', { name: 'Global Indicators' })).toBeVisible();

  await page.getByLabel('Search indicators').fill('title');
  await page.getByRole('button', { name: /Title/ }).click();
  const values = page.getByRole('table', { name: 'Values' });
  await expect(values.getByRole('row')).toHaveCount(4);

  await page.getByRole('button', { name: 'Add value' }).click();
  await page.getByLabel('Code', { exact: true }).fill('dr');
  await page.getByLabel('Display text', { exact: true }).fill('Dr');
  await page.getByRole('button', { name: 'Save value' }).click();
  await expect(page.getByRole('status')).toHaveText('Value added.');
  await expect(values.getByRole('row', { name: /DR/ })).toBeVisible();

  await page.getByRole('button', { name: 'Add value' }).click();
  await page.getByLabel('Code', { exact: true }).fill('MR');
  await page.getByLabel('Display text', { exact: true }).fill('Mister');
  await page.getByRole('button', { name: 'Save value' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText(
    'This code is already used in this indicator',
  );
});

test('adds a value at a chosen sort order and rejects an out-of-range position', async ({
  page,
}) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/masters');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page.getByRole('button', { name: /Title/ }).click();
  const values = page.getByRole('table', { name: 'Values' });

  await page.getByRole('button', { name: 'Add value' }).click();
  await page.getByLabel('Code', { exact: true }).fill('PROF');
  await page.getByLabel('Display text', { exact: true }).fill('Prof');
  await page.getByLabel('Sort order (optional, 1 = first)').fill('1');
  await page.getByRole('button', { name: 'Save value' }).click();
  await expect(page.getByRole('status')).toHaveText('Value added.');
  await expect(values.getByRole('row').nth(1)).toContainText('PROF');

  await page.getByRole('button', { name: 'Add value' }).click();
  await page.getByLabel('Code', { exact: true }).fill('REV');
  await page.getByLabel('Display text', { exact: true }).fill('Rev');
  await page.getByLabel('Sort order (optional, 1 = first)').fill('99');
  await page.getByRole('button', { name: 'Save value' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText(
    'Enter a sort order from 1 to one more than the number of values',
  );
});

test('system values cannot be deactivated', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/masters');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page.getByRole('button', { name: /Gender/ }).click();
  const values = page.getByRole('table', { name: 'Values' });
  await expect(values.getByRole('row', { name: /Male/ })).toContainText('(system)');
  await expect(values.getByRole('button', { name: 'Deactivate' })).toHaveCount(0);
});

test('Global Indicators are not reachable without the masters permission', async ({ page }) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/admin/masters');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Not available yet' })).toBeVisible();
});
