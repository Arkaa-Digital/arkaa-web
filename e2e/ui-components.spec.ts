import { expect, test } from '@playwright/test';

/** Behaviour of the libs/ui primitives on the catalog page (WEB-026 acceptance criterion 1). */
test.beforeEach(async ({ page }) => {
  await page.goto('/ui');
  await expect(page.getByRole('heading', { name: 'Arkaa UI catalog' })).toBeVisible();
});

test('tabs move with the arrow keys, Home and End, and keep one tab in the tab order', async ({
  page,
}) => {
  const tabs = page.getByRole('tablist', { name: 'User views' });
  const users = tabs.getByRole('tab', { name: /Users/ });
  await expect(users).toHaveAttribute('aria-selected', 'true');
  await users.focus();
  await page.keyboard.press('ArrowRight');
  const invites = tabs.getByRole('tab', { name: /Invitations/ });
  await expect(invites).toBeFocused();
  await expect(invites).toHaveAttribute('aria-selected', 'true');
  await expect(users).toHaveAttribute('aria-selected', 'false');
  await expect(users).toHaveAttribute('tabindex', '-1');
  await page.keyboard.press('End');
  await expect(tabs.getByRole('tab', { name: 'Sign-in history' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(users).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Home');
  await expect(users).toHaveAttribute('aria-selected', 'true');
});

test('filter chips are a single choice shown with aria-pressed and their counts', async ({
  page,
}) => {
  const chips = page.getByRole('group', { name: 'Status' });
  const all = chips.getByRole('button', { name: /^All/ });
  const locked = chips.getByRole('button', { name: /^Locked/ });
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await expect(locked).toContainText('3');
  await locked.click();
  await expect(locked).toHaveAttribute('aria-pressed', 'true');
  await expect(all).toHaveAttribute('aria-pressed', 'false');
});

test('toasts confirm, can be dismissed, and errors stay until dismissed', async ({ page }) => {
  await page.clock.install();
  await page.goto('/ui');
  await page.getByRole('button', { name: 'Show success toast' }).click();
  const success = page.getByRole('status').filter({ hasText: 'User saved' });
  await expect(success).toBeVisible();
  await success.getByRole('button', { name: 'Dismiss' }).click();
  await expect(success).toHaveCount(0);

  await page.getByRole('button', { name: 'Show success toast' }).click();
  await page.getByRole('button', { name: 'Show error toast' }).click();
  const error = page.getByRole('alert').filter({ hasText: 'Could not save. Try again.' });
  await page.clock.fastForward(6000);
  await expect(page.getByRole('status').filter({ hasText: 'User saved' })).toHaveCount(0);
  await expect(error).toBeVisible();
  await error.getByRole('button', { name: 'Dismiss' }).click();
  await expect(error).toHaveCount(0);
});

test('the page header exposes breadcrumb, title and actions by role', async ({ page }) => {
  const crumb = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(crumb.getByRole('link', { name: 'Administration' })).toHaveAttribute('href', '/');
  await expect(crumb.getByText('Users', { exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: 'Users', exact: true })).toBeVisible();
  await expect(
    page.locator('arkaa-page-header').getByRole('button', { name: 'Add user' }),
  ).toBeVisible();
});

test('badges and KPI cards read in words, never by colour alone', async ({ page }) => {
  await expect(page.getByLabel('3 pending')).toBeVisible();
  await expect(page.getByLabel('99+ users')).toBeVisible();
  const kpi = page.getByRole('heading', { name: 'Active users' }).locator('..');
  await expect(kpi).toContainText('Up 20% from previous period');
});
