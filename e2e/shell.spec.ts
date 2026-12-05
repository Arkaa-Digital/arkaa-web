import { expect, test } from '@playwright/test';

test('opens the UI catalog and switches both Arkaa and PrimeNG themes by keyboard', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Arkaa' })).toBeVisible();
  await page.getByRole('link', { name: 'UI catalog' }).click();
  await expect(page).toHaveURL(/\/ui$/);
  await expect(page.getByRole('heading', { name: 'Arkaa UI catalog' })).toBeVisible();

  const button = page.getByRole('button', { name: 'Primary button' });
  const theme = page.getByRole('button', { name: 'Dark mode' });
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(247, 249, 252)');
  await expect(button).toHaveCSS('background-color', 'rgb(11, 95, 165)');
  await theme.focus();
  await page.keyboard.press('Space');
  await expect(theme).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(15, 23, 42)');
  await expect(button).toHaveCSS('background-color', 'rgb(147, 197, 253)');
  await page.keyboard.press('Space');
  await expect(theme).toHaveAttribute('aria-pressed', 'false');
});
