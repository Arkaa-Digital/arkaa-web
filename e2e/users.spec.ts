import { expect, test } from '@playwright/test';
import { openAdmin } from './admin-nav';
import { mockKeycloak } from './keycloak-mock';

test('invites a user, disables them and finds them as disabled', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await openAdmin(page, 'Users and roles');
  await expect(page.getByRole('heading', { name: 'Users and roles', level: 1 })).toBeVisible();

  await page.getByRole('button', { name: 'Invite user' }).click();
  const drawer = page.getByRole('dialog', { name: 'Invite user' });
  await drawer.getByLabel('Full name').fill('New Doctor');
  await drawer.getByLabel('Work email').fill('new.doctor@example.test');
  await drawer.getByRole('button', { name: 'Send invitation' }).click();
  await expect(drawer.getByText('Choose a role', { exact: true }).last()).toBeVisible();
  await drawer.getByRole('combobox', { name: 'Role' }).selectOption({ label: 'Doctor' });
  await drawer.getByRole('button', { name: 'Send invitation' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Invitation sent to new.doctor@example.test' }),
  ).toBeVisible();

  const users = page.getByRole('table', { name: 'Users' });
  const row = users.getByRole('row', { name: /New Doctor/ });
  await expect(row).toContainText('Doctor');
  await row.getByRole('button', { name: 'Actions for New Doctor' }).click();
  await page.getByRole('menuitem', { name: 'Disable' }).click();
  await page
    .getByRole('group', { name: 'Status' })
    .getByRole('button', { name: /^Disabled/ })
    .click();
  await expect(users.getByRole('row', { name: /New Doctor/ })).toContainText('Disabled');
  await expect(users.getByRole('row', { name: /Former Clerk/ })).toBeVisible();
  await expect(users.getByRole('row', { name: /Nurse One/ })).toHaveCount(0);
});

test('the user list is not reachable without the user permission', async ({ page }) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/admin/users');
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
  test(`users visual baselines at ${width} px (DOC-007 04 and 04b)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockKeycloak(page, 'tenant-admin');
    await page.goto('/admin/users');
    await page.getByRole('button', { name: 'Main Hospital' }).click();
    await expect(page.getByRole('table', { name: 'Users' })).toContainText('Nurse One');
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`users-${width}.png`, SHOT);
    await page.getByRole('button', { name: 'Invite user' }).click();
    await expect(page.getByRole('dialog', { name: 'Invite user' })).toBeVisible();
    await expect(page).toHaveScreenshot(`invite-user-${width}.png`, SHOT);
  });
}
