import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('loads a licensed module from its remote only when opened', async ({ page }) => {
  const entries: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (url.endsWith('/remoteEntry.json') && !url.startsWith('http://127.0.0.1:4200/'))
      entries.push(url);
  });
  await mockKeycloak(page, 'doctor');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();

  const menu = page.getByRole('navigation', { name: 'Main' });
  await expect(menu.getByRole('link')).toHaveText(['Home', 'My tasks', 'Module template']);
  expect(entries).toEqual([]);

  await menu.getByRole('link', { name: 'Module template' }).click();
  await expect(page).toHaveURL(/\/template$/);
  await expect(page.getByRole('heading', { name: 'Module template' })).toBeVisible();
  expect(entries).toEqual(['http://127.0.0.1:4201/remoteEntry.json']);
  // Shell frame stays: the remote renders inside the layout.
  await expect(
    page.getByRole('banner').getByRole('button', { name: 'Main Hospital' }),
  ).toBeVisible();
});

test('opens a remote route from a deep link after sign-in', async ({ page }) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/template');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Module template' })).toBeVisible();
});

test('a module without a licensed remote has no route', async ({ page }) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, doctor' })).toBeVisible();
  await page.goto('/lab');
  await expect(page.getByRole('heading', { name: 'Not available yet' })).toBeVisible();
});
