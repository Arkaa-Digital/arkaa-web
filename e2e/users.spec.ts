import { expect, test } from '@playwright/test';
import { openAdmin } from './admin-nav';
import { mockKeycloak } from './keycloak-mock';
import { expectAccessible, readyForBaseline, shot } from './visual';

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
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`users-${width}.png`, shot(page));
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Invite user' }).click();
    await expect(page.getByRole('dialog', { name: 'Invite user' })).toBeVisible();
    await expect(page).toHaveScreenshot(`invite-user-${width}.png`, shot(page));
    await expectAccessible(page);
  });
}

test('unlocks a locked user from the user drawer and asks before disabling', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/users');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  const users = page.getByRole('table', { name: 'Users' });
  await expect(users.getByRole('row', { name: /Ward Clerk/ })).toContainText('Locked');
  await users.getByRole('row', { name: /Ward Clerk/ }).dblclick();
  const drawer = page.getByRole('dialog', { name: 'Ward Clerk', exact: true });
  await expect(drawer).toContainText('Locked after repeated failed sign-in attempts');
  await drawer.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Ward Clerk unlocked' })).toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Unlock' })).toHaveCount(0);
  await drawer.getByRole('button', { name: 'Disable user' }).click();
  const confirm = page.getByRole('dialog', { name: 'Disable Ward Clerk?' });
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(drawer).toContainText('Active');
  await drawer.getByRole('button', { name: 'Disable user' }).click();
  await confirm.getByRole('button', { name: 'Disable user' }).click();
  await expect(drawer.getByRole('button', { name: 'Enable user' })).toBeVisible();
});

for (const [width, height] of [
  [1440, 900],
  [768, 900],
  [390, 844],
] as const) {
  test(`user account visual baselines at ${width} px (DOC-007 04c and 04d)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockKeycloak(page, 'tenant-admin');
    await page.goto('/admin/users');
    await page.getByRole('button', { name: 'Main Hospital' }).click();
    const row = page.getByRole('table', { name: 'Users' }).getByRole('row', { name: /Ward Clerk/ });
    await row.getByRole('button', { name: 'Actions for Ward Clerk' }).click();
    await page.getByRole('menuitem', { name: 'View account' }).click();
    const drawer = page.getByRole('dialog', { name: 'Ward Clerk', exact: true });
    await expect(drawer.getByRole('button', { name: 'Unlock' })).toBeVisible();
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`user-account-${width}.png`, shot(page));
    await expectAccessible(page);
    await drawer.getByRole('button', { name: 'Disable user' }).click();
    await expect(page.getByRole('dialog', { name: 'Disable Ward Clerk?' })).toBeVisible();
    await expect(page).toHaveScreenshot(`disable-user-${width}.png`, shot(page));
    await expectAccessible(page);
  });
}
