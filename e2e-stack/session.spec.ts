import { expect, test } from '@playwright/test';

const USER = process.env['ARKAA_STACK_USER'] ?? 'tenant-admin';
const PASSWORD = process.env['ARKAA_STACK_PASSWORD'] ?? 'dev-only-password';

test('signs in against Keycloak, loads GET /api/v1/me and signs out (running stack)', async ({
  page,
}) => {
  await page.goto('/');

  // Keycloak's own sign-in page of the dev realm.
  await expect(page).toHaveURL(/\/realms\/arkaa-dev\/protocol\/openid-connect\/auth/);
  await page.getByLabel(/username/i).fill(USER);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  const me = page.waitForResponse((response) => response.url().endsWith('/api/v1/me'));
  await page.getByRole('button', { name: /sign in/i }).click();

  const session = await me;
  expect(session.status()).toBe(200);
  expect(session.request().headers()['authorization']).toMatch(/^Bearer /);
  expect((await session.json()).tenant.name).toBe('Demo Tenant');
  await page.getByRole('button', { name: 'Account menu' }).click();
  const account = page.getByRole('region', { name: 'Account' });
  await expect(account.getByText(/Demo Tenant/)).toBeVisible();

  // Tokens stay in memory: browser storage holds no token after sign-in.
  const stored = await page.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage }));
  expect(stored).not.toMatch(/access_token|refresh_token|id_token/);

  await account.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/realms\/arkaa-dev\//);
});
