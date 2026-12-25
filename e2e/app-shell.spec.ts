import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { openAdmin } from './admin-nav';
import { mockKeycloak } from './keycloak-mock';

async function signIn(page: Page, role: string, width = 1440, height = 900) {
  await page.setViewportSize({ width, height });
  await mockKeycloak(page, role);
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: `Welcome, ${role}` })).toBeVisible();
}

test('the top bar holds only logo, facility, search, status, bell, help, gear and avatar (WEB-027)', async ({
  page,
}) => {
  await signIn(page, 'tenant-admin');
  const bar = page.getByRole('banner');
  await expect(bar.getByRole('button')).toHaveCount(5);
  await expect(bar.getByRole('button', { name: 'Main Hospital' })).toBeVisible();
  for (const name of ['Notifications', 'Help', 'Administration', 'Account menu']) {
    await expect(bar.getByRole('button', { name })).toBeVisible();
  }
  await expect(bar.getByRole('searchbox', { name: 'Search' })).toBeVisible();
  await expect(bar.getByText('Online')).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Sign out' })).toHaveCount(0);

  await bar.getByRole('button', { name: 'Account menu' }).click();
  const account = page.getByRole('region', { name: 'Account' });
  await expect(account).toContainText('tenant-admin · Demo Tenant');
  const dark = account.getByRole('button', { name: 'Dark' });
  await dark.click();
  await expect(dark).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveClass(/arkaa-dark/);
  await account.getByRole('button', { name: 'Light' }).click();
  await account.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await bar.getByRole('button', { name: 'Account menu' }).click();
  await expect(account.getByRole('button', { name: 'Sign out' })).toBeVisible();
});

test('the gear opens the Administration panel; each group opens its page with a breadcrumb', async ({
  page,
}) => {
  await signIn(page, 'tenant-admin');
  const nav = page.getByRole('navigation', { name: 'Main' }).getByRole('link');
  await expect(nav).toHaveText(['Home', 'My tasks', 'Module template']);

  const gear = page.getByRole('button', { name: 'Administration' });
  await gear.focus();
  await page.keyboard.press('Enter');
  const panel = page.getByRole('region', { name: 'Administration' });
  await expect(gear).toHaveAttribute('aria-expanded', 'true');
  await expect(panel.getByRole('link')).toHaveText([
    /^Organisation/,
    /^Users and roles/,
    /^Settings/,
    /^Masters/,
    /^Workflows/,
    /^Security and sign-in/,
  ]);
  await expect(panel.getByRole('link', { name: /^Organisation/ })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(panel.getByRole('link', { name: /^Users and roles/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(gear).toBeFocused();

  await openAdmin(page, 'Users and roles', 'Roles');
  await expect(page).toHaveURL(/\/admin\/roles$/);
  const crumb = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(crumb).toHaveText(/Administration\s*\/\s*Users and roles/);
  await expect(
    page.getByRole('navigation', { name: 'Users and roles pages' }).getByRole('link', {
      name: 'Roles',
    }),
  ).toHaveAttribute('aria-current', 'page');

  await crumb.getByRole('link', { name: 'Administration' }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'Administration' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: /^Workflows/ })).toBeVisible();
});

test('a role without administration permissions has no gear (BR-SHL-01)', async ({ page }) => {
  await signIn(page, 'doctor');
  await expect(page.getByRole('button', { name: 'Administration' })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText([
    'Home',
    'My tasks',
    'Module template',
  ]);
});

test('the phone width folds navigation behind the menu button', async ({ page }) => {
  await signIn(page, 'tenant-admin', 390, 844);
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const drawer = page.getByRole('region', { name: 'Navigation' });
  await expect(drawer.getByRole('button', { name: 'Close navigation' })).toBeFocused();
  await drawer.getByRole('link', { name: 'My tasks' }).click();
  await expect(page).toHaveURL(/\/my-tasks$/);
  await expect(drawer).toBeHidden();
});

test('the shell has no serious or critical accessibility violations', async ({ page }) => {
  await signIn(page, 'tenant-admin');
  await page.getByRole('button', { name: 'Administration' }).click();
  const result = await new AxeBuilder({ page }).analyze();
  const blocking = result.violations.filter((v) =>
    ['serious', 'critical'].includes(v.impact ?? ''),
  );
  expect(blocking.map((v) => v.id)).toEqual([]);
});

/** Same tolerance as the catalog baselines: font anti-aliasing differs slightly between hosts. */
const SHOT = { animations: 'disabled', maxDiffPixelRatio: 0.02 } as const;

test('Preferences keeps Comfortable and Large for the user after a reload (WEB-032 AC 2)', async ({
  page,
}) => {
  await signIn(page, 'tenant-admin');
  const size = (selector: string, property: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), property);
  expect(await size('html', '--size-topbar')).toBe('48px');

  await page.getByRole('button', { name: 'Account menu' }).click();
  await page
    .getByRole('region', { name: 'Account' })
    .getByRole('button', { name: /Preferences/ })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Preferences' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('radio', { name: 'Comfortable' }).click();
  await dialog.getByRole('radio', { name: 'Large' }).click();
  await expect(dialog.getByRole('radio', { name: 'Large' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('html')).toHaveClass(/arkaa-comfortable/);

  await page.reload();
  const welcome = page.getByRole('heading', { name: 'Welcome, tenant-admin' });
  const picker = page.getByRole('button', { name: 'Main Hospital' });
  await expect(welcome.or(picker).first()).toBeVisible();
  if (!(await welcome.isVisible())) await picker.click();
  await expect(page.locator('html')).toHaveClass(/arkaa-comfortable/);
  await expect(page.locator('html')).toHaveClass(/arkaa-text-large/);
  expect(await size('html', '--size-topbar')).toBe('56px');
  expect(await size('.text-body', 'font-size')).toBe('15px');

  // Another account on the same device starts from the defaults and keeps its own choice.
  const other = await page.context().newPage();
  await signIn(other, 'doctor');
  await expect(other.locator('html')).not.toHaveClass(/arkaa-comfortable/);
  await expect(other.locator('html')).not.toHaveClass(/arkaa-text-large/);
  await other.getByRole('button', { name: 'Account menu' }).click();
  await other
    .getByRole('region', { name: 'Account' })
    .getByRole('button', { name: /Preferences/ })
    .click();
  const otherDialog = other.getByRole('dialog', { name: 'Preferences' });
  await otherDialog.getByRole('radio', { name: 'Small' }).click();
  await otherDialog.getByRole('button', { name: 'Save' }).click();
  await expect(otherDialog).toBeHidden();
  await expect(other.locator('html')).toHaveClass(/arkaa-text-small/);
  await other.reload();
  await expect(
    other
      .getByRole('heading', { name: 'Welcome, doctor' })
      .or(other.getByRole('button', { name: 'Main Hospital' }))
      .first(),
  ).toBeVisible();
  await expect(other.locator('html')).toHaveClass(/arkaa-text-small/);
  await expect(other.locator('html')).not.toHaveClass(/arkaa-comfortable/);
  await other.close();

  // Back on the first account, its own choice is unchanged.
  await page.reload();
  await expect(welcome.or(picker).first()).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/arkaa-comfortable/);
  await expect(page.locator('html')).toHaveClass(/arkaa-text-large/);
  await expect(page.locator('html')).not.toHaveClass(/arkaa-text-small/);
});

for (const [width, height] of [
  [1440, 900],
  [768, 900],
  [390, 844],
] as const) {
  test(`shell visual baselines at ${width} px (DOC-007 01 and 02)`, async ({ page }) => {
    await signIn(page, 'tenant-admin', width, height);
    if (width > 640) {
      // The licensed module remote adds its menu entry after sign-in.
      await expect(
        page
          .getByRole('navigation', { name: 'Main' })
          .getByRole('link', { name: 'Module template' }),
      ).toBeAttached();
    }
    await page.evaluate(() => document.fonts.ready);
    await page.getByRole('button', { name: 'Account menu' }).click();
    await expect(page).toHaveScreenshot(`app-shell-${width}.png`, SHOT);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Administration' }).click();
    await page.mouse.move(0, height - 1);
    await expect(page).toHaveScreenshot(`administration-panel-${width}.png`, SHOT);
  });
}

for (const [width, height] of [
  [1440, 900],
  [768, 900],
  [390, 844],
] as const) {
  test(`Preferences dialog visual baseline at ${width} px (DOC-009 01b)`, async ({ page }) => {
    await signIn(page, 'tenant-admin', width, height);
    await page.evaluate(() => document.fonts.ready);
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page
      .getByRole('region', { name: 'Account' })
      .getByRole('button', { name: /Preferences/ })
      .click();
    await expect(page.getByRole('dialog', { name: 'Preferences' })).toBeVisible();
    await expect(page).toHaveScreenshot(`preferences-${width}.png`, SHOT);
  });
}
