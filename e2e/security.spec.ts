import { expect, test } from '@playwright/test';
import { openAdmin } from './admin-nav';
import { mockKeycloak } from './keycloak-mock';
import { expectAccessible, readyForBaseline, shot } from './visual';

test('shows the password policy read-only and refuses a sign-in address that does not answer', async ({
  page,
}) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await openAdmin(page, 'Security and sign-in');
  await expect(page.getByRole('heading', { name: 'Security and sign-in', level: 1 })).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Single sign-on' })).toHaveAttribute(
    'aria-checked',
    'true',
  );

  const minimum = page.getByRole('spinbutton', { name: 'Minimum length' });
  await expect(minimum).toHaveValue('12');
  await expect(minimum).toHaveAttribute('readonly', '');
  await expect(minimum).toHaveAttribute('aria-readonly', 'true');

  const save = page.locator('arkaa-save-bar').getByRole('button', { name: 'Save', exact: true });
  await page.getByLabel('Provider name shown on the sign-in page').fill('City Care sign-in');
  await save.click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Security settings saved' }),
  ).toBeVisible();
  await expect(minimum).toHaveValue('12');

  await page.getByLabel('Sign-in address').fill('https://login.down.invalid');
  await save.click();
  await expect(page.getByRole('alert').filter({ hasText: 'did not answer' })).toBeVisible();
});

test('the Security and sign-in screen is not reachable without the identity permission', async ({
  page,
}) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/admin/security');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Not available yet' })).toBeVisible();
});

for (const [width, height] of [
  [1440, 900],
  [768, 900],
  [390, 844],
] as const) {
  test(`security visual baseline at ${width} px (DOC-007 09)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockKeycloak(page, 'tenant-admin');
    await page.goto('/admin/security');
    await page.getByRole('button', { name: 'Main Hospital' }).click();
    await expect(page.getByRole('spinbutton', { name: 'Minimum length' })).toBeVisible();
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`security-${width}.png`, shot(page));
    await expectAccessible(page);
  });
}
