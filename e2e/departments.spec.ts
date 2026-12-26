import { expect, test } from '@playwright/test';
import { openAdmin } from './admin-nav';
import { mockKeycloak } from './keycloak-mock';

test('departments list the facility departments and add one', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await openAdmin(page, 'Organisation', 'Departments');
  const table = page.getByRole('table', { name: 'Departments' });
  await expect(table.getByRole('row', { name: /GEN-MED/ })).toContainText('CC-100 Medicine');
  await page.getByRole('button', { name: 'Add department' }).click();
  await page.getByLabel('Department code').fill('card');
  await page.getByLabel('Department name').fill('Cardiology');
  await page.getByLabel('Cost centre').selectOption({ label: 'CC-100 Medicine' });
  await page.getByRole('button', { name: 'Save department' }).click();
  await expect(page.getByRole('status')).toHaveText('Department CARD saved.');
  await expect(table.getByRole('row', { name: /CARD/ })).toContainText('Cardiology');
});

test('Ctrl+S in the Add department drawer saves the department once', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await openAdmin(page, 'Organisation', 'Departments');
  const table = page.getByRole('table', { name: 'Departments' });
  await page.getByRole('button', { name: 'Add department' }).click();
  await page.getByLabel('Department code').fill('neph');
  await page.getByLabel('Department name').fill('Nephrology');
  await page.getByLabel('Cost centre').selectOption({ label: 'CC-100 Medicine' });
  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.getByRole('status')).toHaveText('Department NEPH saved.');
  await expect(table.getByRole('row', { name: /NEPH/ })).toHaveCount(1);
});
