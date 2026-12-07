import { expect, test } from '@playwright/test';

test('opens the UI catalog and switches both Arkaa and PrimeNG themes by keyboard', async ({
  page,
}) => {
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
