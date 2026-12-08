import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('signs in with Authorization Code + PKCE, picks a facility and remembers it', async ({
  page,
}) => {
  const authorize = await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Choose a facility' })).toBeVisible();
  const params = authorize[0].params;
  expect(params.get('client_id')).toBe('arkaa-web');
  expect(params.get('response_type')).toBe('code');
  expect(params.get('code_challenge_method')).toBe('S256');
  expect(params.get('code_challenge')).toMatch(/^[\w-]{43}$/);
  expect(authorize[0].verifierMatched).toBe(true);

  await page.getByRole('button', { name: 'City Clinic' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, tenant-admin' })).toBeVisible();
  const menu = page.getByRole('navigation', { name: 'Main' }).getByRole('link');
  await expect(menu).toHaveText([
    'Home',
    'Organisation',
    'Departments',
    'Wards and beds',
    'Users and roles',
    'Roles and permissions',
    'Settings',
    'Number series',
    'Masters',
    'Workflows',
    'Run monitor',
    'My tasks',
    'Module template',
  ]);
  await expect(page.getByLabel('Facility')).toHaveValue('0190a000-0000-7000-8000-000000000002');

  await page.reload();
  await expect(page.getByText('City Clinic', { exact: true }).last()).toBeVisible();
  await expect(page.getByLabel('Facility')).toBeVisible();
});

test('shows only the menus the role may use and switches facility back to home', async ({
  page,
}) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/admin/organisation');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  const menu = page.getByRole('navigation', { name: 'Main' }).getByRole('link');
  await expect(menu).toHaveText(['Home', 'My tasks', 'Module template']);
  await expect(page.locator('[data-slot="patient-banner"]')).toBeAttached();

  await page.getByLabel('Facility').selectOption({ label: 'City Clinic' });
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Welcome, doctor' })).toBeVisible();
});
