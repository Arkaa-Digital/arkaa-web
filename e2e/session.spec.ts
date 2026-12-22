import { expect, test } from '@playwright/test';
import { ISSUER, mockKeycloak } from './keycloak-mock';

test('signs in, shows the session from GET /api/v1/me and signs out (WEB-023)', async ({
  page,
}) => {
  await mockKeycloak(page, 'tenant-admin');
  const me = page.waitForRequest('**/api/v1/me');
  await page.goto('/');
  expect((await me).headers()['authorization']).toMatch(/^Bearer /);

  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, tenant-admin' })).toBeVisible();
  await page.getByRole('button', { name: 'Account menu' }).click();
  const account = page.getByRole('region', { name: 'Account' });
  await expect(account.getByText('tenant-admin · Demo Tenant')).toBeVisible();

  const logout = page.waitForRequest((request) =>
    request.url().startsWith(`${ISSUER}/protocol/openid-connect/logout`),
  );
  await account.getByRole('button', { name: 'Sign out' }).click();
  const params = new URL((await logout).url()).searchParams;
  expect(params.get('id_token_hint')).toBeTruthy();
});
