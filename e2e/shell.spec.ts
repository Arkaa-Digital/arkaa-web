import { expect, test } from '@playwright/test';

test('opens the UI catalog and switches the Arkaa themes by keyboard', async ({ page }) => {
  await page.goto('/ui');
  await expect(page.getByRole('heading', { name: 'Arkaa', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Arkaa UI catalog' })).toBeVisible();

  const button = page.getByRole('button', { name: 'Primary button' });
  const theme = page.getByRole('button', { name: 'Dark mode' });
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(button).toHaveCSS('background-color', 'rgb(188, 91, 0)');
  await theme.focus();
  await page.keyboard.press('Space');
  await expect(theme).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(28, 23, 20)');
  await expect(button).toHaveCSS('background-color', 'rgb(245, 163, 92)');
  await page.keyboard.press('Space');
  await expect(theme).toHaveAttribute('aria-pressed', 'false');

  const contrast = page.getByRole('button', { name: 'High contrast' });
  await contrast.click();
  await expect(contrast).toHaveAttribute('aria-pressed', 'true');
  await expect(button).toHaveCSS('background-color', 'rgb(122, 58, 0)');
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(0, 0, 0)');
});

test('confirms a destructive action from the catalog with Cancel focused first', async ({
  page,
}) => {
  await page.goto('/ui');
  await page.getByRole('button', { name: 'Deactivate user' }).click();
  const dialog = page.getByRole('dialog', { name: 'Deactivate Asha Rao?' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Deactivate user' }).click();
  await dialog.getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'User deactivated' })).toBeVisible();
});
