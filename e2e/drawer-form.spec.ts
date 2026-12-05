import { expect, test } from '@playwright/test';

test('drawer form flags sections with errors and expands them on save', async ({ page }) => {
  await page.goto('/ui');
  await page.getByRole('button', { name: 'Open drawer form' }).click();
  const drawer = page.getByRole('dialog', { name: 'New patient (example)' });
  await expect(drawer).toBeVisible();

  const contact = drawer.getByRole('button', { name: /Contact/ });
  await contact.click();
  await expect(contact).toHaveAttribute('aria-expanded', 'false');

  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer.getByRole('button', { name: /Basic identity/ })).toContainText('1 error');
  await expect(contact).toContainText('1 error');
  await expect(contact).toHaveAttribute('aria-expanded', 'true');
  await expect(drawer.getByLabel('Full name')).toBeFocused();

  await drawer.getByLabel('Full name').fill('Test Patient');
  await drawer.getByLabel('Primary mobile').fill('9876543210');
  await expect(contact).not.toContainText('error');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('status')).toHaveText('Saved Test Patient');
});

test('Escape closes the drawer and returns focus to the opener', async ({ page }) => {
  await page.goto('/ui');
  const opener = page.getByRole('button', { name: 'Open drawer form' });
  await opener.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(opener).toBeFocused();
});
