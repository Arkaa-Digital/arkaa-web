import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('shows the approved sign-in artboard and starts the hospital sign-in', async ({ page }) => {
  const authorize = await mockKeycloak(page, 'tenant-admin');
  await page.goto('/sign-in');

  const brand = page.getByRole('region', { name: 'Arkaa Digital' });
  await expect(brand.getByRole('img', { name: 'Arkaa Digital' })).toBeVisible();
  await expect(brand).toHaveCSS('background-color', 'rgb(247, 242, 234)');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use offline PIN' })).toBeDisabled();

  const signIn = page.getByRole('button', { name: 'Sign in with hospital account' });
  await expect(signIn).toHaveCSS('background-color', 'rgb(188, 91, 0)');
  await expect(signIn).toHaveCSS('color', 'rgb(255, 255, 255)');
  await signIn.click();
  await expect.poll(() => authorize.length).toBeGreaterThan(0);
  expect(authorize[0].params.get('code_challenge_method')).toBe('S256');
});
