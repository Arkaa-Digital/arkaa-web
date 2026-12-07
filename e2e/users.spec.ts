import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('invites a user, disables them and finds them as disabled', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Users and roles' })
    .click();
  await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();

  await page.getByRole('button', { name: 'Invite user' }).click();
  await page.getByLabel('Full name').fill('New Doctor');
  await page.getByLabel('Email').fill('new.doctor@example.test');
  await page.getByRole('button', { name: 'Send invite' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Choose a role');
  await page.getByLabel('Role').selectOption('doctor');
  await page.getByRole('button', { name: 'Send invite' }).click();
  await expect(page.getByRole('status')).toHaveText('Invitation sent to new.doctor@example.test.');

  const users = page.getByRole('table', { name: 'Users' });
  await users
    .getByRole('row', { name: /New Doctor/ })
    .getByRole('button', { name: 'Disable' })
    .click();
  await page.getByLabel('Status').selectOption('DISABLED');
  await expect(users.getByRole('row', { name: /New Doctor/ })).toContainText('DISABLED');
  await expect(users.getByRole('row', { name: /Former Clerk/ })).toBeVisible();
  await expect(users.getByRole('row', { name: /Nurse One/ })).toHaveCount(0);
});

test('the user list is not reachable without the user permission', async ({ page }) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/admin/users');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Not available yet' })).toBeVisible();
});
