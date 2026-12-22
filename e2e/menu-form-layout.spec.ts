import { expect, test } from '@playwright/test';

test('menu opens with the keyboard, skips disabled items and returns focus', async ({ page }) => {
  await page.goto('/ui');
  const trigger = page.getByRole('button', { name: 'Actions', exact: true });
  await trigger.focus();
  await page.keyboard.press('ArrowDown');
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(menu.getByRole('menuitem', { name: 'Edit details' })).toBeFocused();

  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'Deactivate' })).toBeFocused();
  await page.keyboard.press('r');
  await expect(menu.getByRole('menuitem', { name: 'Reset password' })).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await page.getByRole('menuitem', { name: 'Reset password' }).click();
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(page.getByText('Chosen: Reset password')).toBeVisible();
});

test('icon-only menu trigger has an accessible name and closes on an outside click', async ({
  page,
}) => {
  await page.goto('/ui');
  await page.getByRole('button', { name: 'More actions for Asha Rao' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.getByRole('heading', { name: 'Arkaa UI catalog' }).click();
  await expect(page.getByRole('menu')).toBeHidden();
});

test('form layout shows one error line per field and enables Save on change', async ({ page }) => {
  await page.goto('/ui');
  const form = page.locator('#facility-demo');
  const save = form.getByRole('button', { name: 'Save' });
  await expect(save).toBeDisabled();
  await expect(form.getByText('Shown on wristbands and labels, up to 12 characters')).toBeVisible();

  await form.getByLabel('Short name').fill('A very long short name');
  await expect(form.getByText('You have unsaved changes')).toBeVisible();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(form.getByText('Enter facility name')).toBeVisible();
  await expect(form.getByText('Choose a facility type')).toBeVisible();
  await expect(form.getByText('Use 12 characters or fewer')).toBeVisible();
  await expect(form.getByLabel('Facility name')).toHaveAttribute('aria-invalid', 'true');

  await form.getByLabel('Facility name').fill('Arkaa General Hospital');
  await form.getByLabel('Short name').fill('AGH');
  await form.getByLabel('Type').selectOption('hospital');
  await save.click();
  await expect(page.getByText('Facility saved')).toBeVisible();
  await expect(save).toBeDisabled();
});
