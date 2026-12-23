import { expect, test } from '@playwright/test';
import { openAdmin } from './admin-nav';
import { mockKeycloak } from './keycloak-mock';
import { expectAccessible, readyForBaseline, shot } from './visual';

test('opens a workflow, checks the text by line, tests it as a draft and publishes it', async ({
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
  await expect(page.getByText('Version 2 is live.')).toBeVisible();
  await expect(page.getByText('Approval by Billing manager, due in 2 hours')).toBeVisible();
  const definition = page.getByLabel('Workflow text');
  const text = await definition.inputValue();
  await definition.fill(text.replace('type: approval', 'type: approve'));
  await expect(page.getByText('Line 10: Unknown step type "approve"')).toBeVisible();
  await expect(page.getByText('1 problem', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await expect(page.getByText('No problems found')).toBeVisible();

  await page.getByRole('button', { name: 'Test with sample data' }).click();
  await expect(page.getByRole('status')).toHaveText('Test passed. Nothing was saved.');
  await page.getByRole('tab', { name: 'Versions' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Version 3' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Text' }).click();
  await expect(page.getByText('no one was notified')).toBeVisible();
  await page.getByRole('button', { name: 'Publish version 3' }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('instead of version 2');
  await dialog.getByRole('button', { name: 'Publish version 3' }).click();
  await expect(page.getByRole('status')).toHaveText('Version 3 is live.');
  await page.getByRole('tab', { name: 'Versions' }).click();
  const versions = page.getByRole('listitem');
  await expect(versions.filter({ hasText: 'Version 3' })).toContainText('Live');
  await expect(versions.filter({ hasText: 'Version 2' })).toContainText('Retired');
});

test('publishes a tested version only while the text is saved', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/workflows/wf-refund');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByText('You are editing a tested draft of version 1')).toBeVisible();
  const publish = page.getByRole('button', { name: 'Publish version 1' }).first();
  await expect(publish).toBeEnabled();
  const definition = page.getByLabel('Workflow text');
  const text = await definition.inputValue();
  await definition.fill(text + '\n# unsaved');
  await expect(page.getByRole('button', { name: /^Publish version/ }).first()).toBeDisabled();
  await definition.fill(text);
  await publish.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publish version 1' }).click();
  await expect(page.getByRole('status')).toHaveText('Version 1 is live.');
});

test('starts a new workflow from a template as a draft', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/workflows');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page.getByRole('button', { name: 'New workflow' }).click();
  await page.getByRole('button', { name: 'Use Discharge clearance' }).click();
  await expect(page.getByRole('heading', { name: 'Discharge clearance' })).toBeVisible();
  await expect(page.getByText('Not live yet. You are editing a draft of version 1')).toBeVisible();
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

for (const [width, height] of [
  [1440, 900],
  [768, 900],
  [390, 844],
] as const) {
  test(`workflow editor visual baseline at ${width} px (DOC-007 08b)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockKeycloak(page, 'tenant-admin');
    await page.goto('/admin/workflows/wf-refund');
    await page.getByRole('button', { name: 'Main Hospital' }).click();
    await expect(page.getByText('No problems found')).toBeVisible();
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`workflow-editor-${width}.png`, shot(page));
    await expectAccessible(page);
  });
}
