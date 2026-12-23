import { expect, test } from '@playwright/test';
import { openAdmin } from './admin-nav';
import { mockKeycloak } from './keycloak-mock';
import { expectAccessible, readyForBaseline, shot } from './visual';

test('filters runs, opens a failed run with masked patient data and starts it again', async ({
  page,
}) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await openAdmin(page, 'Workflows', 'Runs');
  await expect(page.getByRole('heading', { name: 'Workflows', level: 1 })).toBeVisible();
  const table = page.getByRole('table', { name: 'Workflow runs' });
  const rows = table.locator('tbody tr');
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toContainText('Billing officer approves');
  await expect(rows.first()).toContainText('Today, 10:12');
  await expect(rows.first()).toContainText('Waiting');
  await expect(table).not.toContainText('WAITING');
  await expect(table).not.toContainText('run-');
  await page
    .getByRole('group', { name: 'Runs' })
    .getByRole('button', { name: /^Failed/ })
    .click();
  await expect(rows).toHaveCount(2);
  await rows.filter({ hasText: 'Discharge summary export' }).dblclick();
  const drawer = page.getByRole('dialog');
  await expect(drawer).toContainText('Archive endpoint did not answer');
  await expect(drawer).not.toContainText('Synthetic Patient');
  await drawer.getByRole('button', { name: 'Retry run' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'started again' })).toHaveText(
    'Discharge summary export started again (attempt 2).',
  );
});

for (const [width, height] of [
  [1440, 900],
  [768, 900],
  [390, 844],
] as const) {
  test(`workflow runs visual baseline at ${width} px (DOC-007 08d)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockKeycloak(page, 'tenant-admin');
    await page.goto('/');
    await page.getByRole('button', { name: 'Main Hospital' }).click();
    await openAdmin(page, 'Workflows', 'Runs');
    await expect(
      page.getByRole('table', { name: 'Workflow runs' }).locator('tbody tr'),
    ).toHaveCount(4);
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`workflow-runs-${width}.png`, shot(page));
    await expectAccessible(page);
  });
}
