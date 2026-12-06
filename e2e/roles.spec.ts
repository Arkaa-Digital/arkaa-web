import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('clones a default role, ticks a permission and saves', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Roles and permissions' })
    .click();

  await page.getByRole('button', { name: 'Front desk (template)' }).click();
  await expect(page.getByText('Default role: a read-only template.')).toBeVisible();
  await expect(page.getByLabel('PAT.REG.CREATE')).toBeChecked();
  await expect(page.getByLabel('PAT.REG.CREATE')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
  await expect(page.getByText('Test Desk 01')).toBeVisible();
  await expect(page.getByLabel(/^SA\./)).toHaveCount(0);

  await page.getByLabel('New role code').fill('front desk');
  await page.getByRole('button', { name: 'Clone' }).click();
  await expect(page.getByRole('alert')).toContainText('capital letters');

  await page.getByLabel('New role code').fill('FRONT_DESK_NIGHT');
  await page.getByLabel('New role name').fill('Night desk');
  await page.getByRole('button', { name: 'Clone' }).click();
  await expect(page.getByRole('status')).toHaveText('Cloned as FRONT_DESK_NIGHT.');
  await expect(page.getByRole('heading', { name: 'Night desk · FRONT_DESK_NIGHT' })).toBeVisible();
  await expect(page.getByText('Nobody yet.')).toBeVisible();

  await page.getByLabel('BIL.INVOICE.VIEW').check();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status')).toHaveText('Saved.');
  await page.getByRole('button', { name: 'Front desk (template)' }).click();
  await expect(page.getByLabel('BIL.INVOICE.VIEW')).not.toBeChecked();
  await page.getByRole('button', { name: 'Night desk' }).click();
  await expect(page.getByLabel('BIL.INVOICE.VIEW')).toBeChecked();

  await page.getByLabel('IAM.USER.VIEW').check();
  await expect(page.getByLabel('Requires MFA')).toBeChecked();
  await expect(page.getByText('Required: this role holds admin permissions.')).toBeVisible();
});

test('roles are not reachable without IAM.ROLE.VIEW', async ({ page }) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/admin/roles');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Not available yet' })).toBeVisible();
});
