import { expect, test } from '@playwright/test';
import { openAdmin } from './admin-nav';
import { mockKeycloak } from './keycloak-mock';
import { expectAccessible, readyForBaseline, shot } from './visual';

test('shows the password policy read-only and keeps one way to sign in', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await openAdmin(page, 'Security and sign-in');
  await expect(page.getByRole('heading', { name: 'Security and sign-in', level: 1 })).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Single sign-on' })).toHaveAttribute(
    'aria-checked',
    'true',
  );

  const minimum = page.getByRole('spinbutton', { name: 'Minimum length' });
  await expect(minimum).toHaveValue('12');
  await expect(minimum).toHaveAttribute('readonly', '');
  await expect(minimum).toHaveAttribute('aria-readonly', 'true');

  const save = page.locator('arkaa-save-bar').getByRole('button', { name: 'Save', exact: true });
  await page.getByRole('switch', { name: 'Sign in with a password' }).click();
  await save.click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Security settings saved' }),
  ).toBeVisible();
  await expect(minimum).toHaveValue('12');

  await page.getByRole('switch', { name: 'Single sign-on' }).click();
  await save.click();
  await expect(page.getByRole('alert').filter({ hasText: 'without a working way' })).toBeVisible();
});

test('adds a provider, enables it only after a passed test and deletes one', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/security');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  const providers = page.getByRole('region', { name: 'Identity providers' });
  await expect(providers.getByRole('switch', { name: 'Enable Partner clinics' })).toBeDisabled();

  await providers.getByRole('button', { name: 'Add provider' }).click();
  const drawer = page.getByRole('dialog', { name: 'Add provider' });
  await drawer.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(drawer.getByText('Enter the client secret')).toBeVisible();
  await drawer.getByLabel('Name on the sign-in page').fill('Lab partners');
  await drawer.getByLabel('Metadata address').fill('https://login.lab.invalid');
  await drawer.getByLabel('Client or entity ID').fill('arkaa-hms');
  await drawer.getByLabel('Client secret').fill('fixture-secret');
  await drawer.getByLabel('Allowed email domains').fill('lab.example');
  await drawer.getByRole('button', { name: 'Test connection' }).click();
  const named = page.getByRole('dialog', { name: 'Lab partners' });
  await expect(named.getByRole('alert').filter({ hasText: 'Connection failed' })).toBeVisible();
  await expect(named.getByLabel('Client secret')).toHaveValue('');
  await named.getByLabel('Metadata address').fill('https://login.lab.example');
  await named.getByRole('button', { name: 'Test connection' }).click();
  await expect(named.getByRole('status').filter({ hasText: 'Test passed' })).toBeVisible();
  await named.getByRole('button', { name: 'Close', exact: true }).last().click();

  const lab = providers.getByRole('switch', { name: 'Enable Lab partners' });
  await expect(lab).toBeEnabled();
  await lab.click();
  await expect(lab).toHaveAttribute('aria-checked', 'true');

  await providers.getByRole('button', { name: 'Actions for Partner clinics' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete provider' }).click();
  await expect(providers.getByText('Partner clinics')).toHaveCount(0);
});

test('shows the providers read-only without the manage permission', async ({ page }) => {
  await mockKeycloak(page, 'identity-viewer');
  await page.goto('/admin/security');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  const providers = page.getByRole('region', { name: 'Identity providers' });
  await expect(providers.getByText('City Care staff account')).toBeVisible();
  await expect(providers.getByRole('button', { name: 'Add provider' })).toHaveCount(0);
  await expect(providers.getByRole('button', { name: /^Actions for/ })).toHaveCount(0);
  await expect(
    providers.getByRole('switch', { name: 'Enable City Care staff account' }),
  ).toBeDisabled();
  await expect(page.getByRole('switch', { name: 'Sign in with a password' })).toBeDisabled();
});

test('the Security and sign-in screen is not reachable without the identity permission', async ({
  page,
}) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/admin/security');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Not available yet' })).toBeVisible();
});

// Baselines show the screen at rest: with menu motion on, a click on a menu item that is still
// entering makes the test runner scroll the page to retry, which moves the screen under the shot.
test.describe('security visual baselines', () => {
  test.use({ reducedMotion: 'reduce' });

  for (const [width, height] of [
    [1440, 900],
    [768, 900],
    [390, 844],
  ] as const) {
    test(`security visual baseline at ${width} px (DOC-007 09)`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await mockKeycloak(page, 'tenant-admin');
      await page.goto('/admin/security');
      await page.getByRole('button', { name: 'Main Hospital' }).click();
      await expect(page.getByRole('spinbutton', { name: 'Minimum length' })).toBeVisible();
      await expect(page.getByRole('switch', { name: 'Enable Partner clinics' })).toBeVisible();
      await readyForBaseline(page);
      await expect(page).toHaveScreenshot(`security-${width}.png`, shot(page));
      await expectAccessible(page);

      // DOC-007 09c: the saved provider tested from its drawer.
      await page.getByRole('button', { name: 'Actions for Partner clinics' }).click();
      await page.getByRole('menuitem', { name: 'Edit' }).click();
      const drawer = page.getByRole('dialog', { name: 'Partner clinics' });
      await drawer.getByRole('button', { name: 'Test connection' }).click();
      await expect(drawer.getByRole('status').filter({ hasText: 'Test passed' })).toBeVisible();
      await readyForBaseline(page);
      await expect(page).toHaveScreenshot(`security-provider-${width}.png`, shot(page));
      await expectAccessible(page);

      // DOC-007 09d: a failed test.
      await drawer.getByLabel('Metadata address').fill('https://idp.partners.invalid/metadata');
      await drawer.getByRole('button', { name: 'Test connection' }).click();
      await expect(
        drawer.getByRole('alert').filter({ hasText: 'Connection failed' }),
      ).toBeVisible();
      await expect(page.getByText('Provider saved')).toBeHidden({ timeout: 10_000 });
      await readyForBaseline(page);
      await expect(page).toHaveScreenshot(`security-provider-failed-${width}.png`, shot(page));
      await drawer.getByRole('button', { name: 'Close', exact: true }).last().click();

      // DOC-007 09e: delete confirmation.
      await page.getByRole('button', { name: 'Actions for Partner clinics' }).click();
      await page.getByRole('menuitem', { name: 'Delete' }).click();
      await expect(page.getByRole('button', { name: 'Delete provider' })).toBeVisible();
      await page.evaluate(() =>
        document.querySelectorAll('*').forEach((element) => (element.scrollLeft = 0)),
      );
      await readyForBaseline(page);
      await expect(page).toHaveScreenshot(`security-delete-${width}.png`, shot(page));
      await expectAccessible(page);
    });
  }
});

test('Escape on a drawer with typed input asks before discarding it (WEB-034 AC 1)', async ({
  page,
}) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/security');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  const providers = page.getByRole('region', { name: 'Identity providers' });
  const add = providers.getByRole('button', { name: 'Add provider' });
  await add.click();
  const drawer = page.getByRole('dialog', { name: 'Add provider' });
  const name = drawer.getByLabel('Name on the sign-in page');
  await name.fill('Lab partners');
  await page.keyboard.press('Escape');
  const ask = page.getByRole('dialog', { name: 'Discard changes?' });
  await expect(ask).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(ask).toBeHidden();
  await expect(drawer).toBeVisible();
  await expect(name).toBeFocused();
  await expect(name).toHaveValue('Lab partners');
  // An Escape pressed while the question is still closing is ignored; the next press asks.
  await expect(async () => {
    if (!(await ask.isVisible())) await page.keyboard.press('Escape');
    await expect(ask).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await ask.getByRole('button', { name: 'Discard' }).click();
  await expect(drawer).toBeHidden();
  await expect(add).toBeFocused();
});
