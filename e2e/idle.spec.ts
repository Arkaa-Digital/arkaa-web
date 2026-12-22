import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('warns before idle sign-out, stays signed in on request, then signs out (TC-SHL-04)', async ({
  page,
}) => {
  await page.clock.install();
  await mockKeycloak(page, 'doctor');
  const logout = page.waitForRequest(
    (request) => request.url().endsWith('/logout') || request.url().includes('/logout?'),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, doctor' })).toBeVisible();

  const warning = page.getByRole('alertdialog', { name: 'Signing out soon' });
  await page.clock.fastForward('14:01');
  await expect(warning).toBeVisible();
  await warning.getByRole('button', { name: 'Stay signed in' }).click();
  await expect(warning).toBeHidden();

  await page.clock.fastForward('14:01');
  await expect(warning).toBeVisible();
  await page.clock.fastForward('01:00');
  await logout;
});

test('keeps an open form on the device at idle sign-out and reopens it after the next sign-in (BR-SHL-02)', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.clock.install();
  await mockKeycloak(page, 'tenant-admin');
  // After sign-out land on a static file of the app origin, so its device storage can be read.
  await page.route('**/logout**', (route) =>
    route.fulfill({ status: 302, headers: { location: `${baseURL}/assets/config.json` } }),
  );
  const logout = page.waitForRequest((request) => request.url().includes('/logout'));
  await page.goto('/admin/masters');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page.getByRole('button', { name: /^Title/ }).click();
  await page.getByRole('button', { name: 'Add value' }).click();
  const form = page.getByRole('dialog', { name: 'Add value' });
  await form.getByRole('textbox', { name: 'Code', exact: true }).fill('PROF');
  await form.getByRole('textbox', { name: 'Display text', exact: true }).fill('Prof');
  await page.clock.fastForward('15:01');
  await logout;
  let kept: [string, string][] = [];
  await expect
    .poll(async () => {
      kept = await page
        .evaluate(() =>
          Object.entries(localStorage).filter(([key]) => key.startsWith('arkaa.draft.')),
        )
        .catch(() => []);
      return kept.length;
    })
    .toBe(1);

  const next = await browser.newContext({ baseURL });
  await next.addInitScript((entries) => {
    for (const [key, value] of entries) localStorage.setItem(key, value);
  }, kept);
  const again = await next.newPage();
  await mockKeycloak(again, 'tenant-admin');
  await again.goto('/admin/masters');
  await again.getByRole('button', { name: 'Main Hospital' }).click();
  const drawer = again.getByRole('dialog', { name: 'Add value' });
  await expect(drawer.getByRole('textbox', { name: 'Code', exact: true })).toHaveValue('PROF');
  await expect(drawer.getByRole('textbox', { name: 'Display text', exact: true })).toHaveValue(
    'Prof',
  );
  await next.close();
});
