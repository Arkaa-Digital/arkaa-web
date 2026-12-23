import { expect, test } from '@playwright/test';
import { openAdmin } from './admin-nav';
import { mockKeycloak } from './keycloak-mock';
import { expectAccessible, readyForBaseline, shot } from './visual';

test('opens a workflow, reports a validation error by line and saves a new draft', async ({
  page,
}) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await openAdmin(page, 'Workflows');

  const rows = page.getByRole('table', { name: 'Workflows' }).locator('tbody tr');
  await expect(rows).toHaveCount(3);
  await expect(rows.filter({ hasText: 'Discount approval' })).toContainText('Billing');
  await expect(rows.filter({ hasText: 'Discount approval' })).toContainText('Active');
  await expect(page.getByRole('table', { name: 'Workflows' })).not.toContainText('BIL');
  const status = page.getByRole('group', { name: 'Status' });
  await status.getByRole('button', { name: /^Tested/ }).click();
  await expect(rows).toHaveCount(1);
  await status.getByRole('button', { name: /^All/ }).click();
  await expect(rows).toHaveCount(3);
  await rows.filter({ hasText: 'Discount approval' }).dblclick();

  await expect(page.getByRole('heading', { name: 'Discount approval' })).toBeVisible();
  await expect(page.getByText('Version 2 · PUBLISHED')).toBeVisible();
  const definition = page.getByLabel('Definition');
  await expect(definition).not.toBeEditable();
  await expect(page.getByRole('button', { name: 'Publish' })).toBeDisabled();
  await page.getByRole('button', { name: 'Edit as new draft' }).click();

  const text = await definition.inputValue();
  await definition.fill(text.replace('type: approval', 'type: approve'));
  await page.getByRole('button', { name: 'Validate' }).click();
  await expect(page.getByRole('alert')).toHaveText('Line 10: Unknown step type "approve"');

  await definition.fill(text);
  await page.getByRole('button', { name: 'Validate' }).click();
  await expect(page.getByRole('status')).toHaveText('No problems found.');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Version 3 · DRAFT')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish' })).toBeDisabled();
  await page.getByRole('button', { name: 'Run test' }).click();
  await expect(page.getByText('Version 3 · TESTED')).toBeVisible();
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Version 3 · PUBLISHED')).toBeVisible();
});

test('publishes a tested version only while the text is saved', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/workflows/wf-refund');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByText('Version 1 · TESTED')).toBeVisible();
  const publish = page.getByRole('button', { name: 'Publish' });
  await expect(publish).toBeEnabled();
  const definition = page.getByLabel('Definition');
  const text = await definition.inputValue();
  await definition.fill(text + '\n# unsaved');
  await expect(publish).toBeDisabled();
  await definition.fill(text);
  await publish.click();
  await expect(page.getByText('Version 1 · PUBLISHED')).toBeVisible();
});

test('starts a new workflow from a template as a draft', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/workflows');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page.getByRole('button', { name: 'New workflow' }).click();
  await page.getByRole('button', { name: 'Use Discharge clearance' }).click();
  await expect(page.getByRole('heading', { name: 'Discharge clearance' })).toBeVisible();
  await expect(page.getByText('Version 1 · DRAFT')).toBeVisible();
});

test('workflows are not reachable without the workflow permission', async ({ page }) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/admin/workflows');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Not available yet' })).toBeVisible();
});

for (const [width, height] of [
  [1440, 900],
  [768, 900],
  [390, 844],
] as const) {
  test(`workflow library visual baseline at ${width} px (DOC-007 08)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockKeycloak(page, 'tenant-admin');
    await page.goto('/admin/workflows');
    await page.getByRole('button', { name: 'Main Hospital' }).click();
    await expect(page.getByRole('table', { name: 'Workflows' }).locator('tbody tr')).toHaveCount(3);
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`workflows-${width}.png`, shot(page));
    await expectAccessible(page);
  });
}
