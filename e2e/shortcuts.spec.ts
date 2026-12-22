import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('Ctrl+K focuses search, Alt+n opens visible menu sections and the help panel lists shortcuts', async ({
  page,
}) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'City Clinic' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, tenant-admin' })).toBeVisible();

  await page.keyboard.press('Control+k');
  await expect(page.getByRole('searchbox', { name: 'Search' })).toBeFocused();

  await page.keyboard.press('Alt+2');
  await expect(page).toHaveURL(/\/my-tasks$/);
  await page.keyboard.press('Alt+1');
  await expect(page).toHaveURL(/\/$/);

  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(help).toContainText('Ctrl+K');
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
});

test('Alt+n skips menu sections the role cannot see', async ({ page }) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  const menu = page.getByRole('navigation', { name: 'Main' }).getByRole('link');
  await expect(menu).toHaveText(['Home', 'My tasks', 'Module template']);
  const second = await menu.nth(1).getAttribute('href');
  await page.keyboard.press('Alt+2');
  await expect(page).toHaveURL(new RegExp(`${second}$`));
  await page.keyboard.press('Alt+3');
  await expect(page).toHaveURL(new RegExp(`${second}$`));
});
