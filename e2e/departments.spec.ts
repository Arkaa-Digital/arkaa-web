import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('departments list the facility departments and add one', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Departments' })
    .click();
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
