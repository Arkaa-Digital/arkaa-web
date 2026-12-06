import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('warns before idle sign-out, stays signed in on request, then signs out (TC-SHL-04)', async ({
  page,
}) => {
  await page.clock.install();
  await mockKeycloak(page, 'doctor');
  const logout = page.waitForRequest(
    (request) => request.url().endsWith('/logout') || request.url().includes('/logout?'),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, doctor' })).toBeVisible();

  const warning = page.getByRole('alertdialog', { name: 'Signing out soon' });
  await page.clock.fastForward('14:01');
  await expect(warning).toBeVisible();
  await warning.getByRole('button', { name: 'Stay signed in' }).click();
  await expect(warning).toBeHidden();

  await page.clock.fastForward('14:01');
  await expect(warning).toBeVisible();
  await page.clock.fastForward('01:00');
  await logout;
});
