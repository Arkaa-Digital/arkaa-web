import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('opens a workflow, reports a validation error by line and saves a new draft', async ({
  page,
}) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Workflows' })
    .click();

  const rows = page.getByRole('table', { name: 'Workflows' }).locator('tbody tr');
  await expect(rows).toHaveCount(3);
  await page.getByLabel('Status').selectOption('TESTED');
  await expect(rows).toHaveCount(1);
  await page.getByLabel('Status').selectOption('');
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

test('clones a template into a new draft', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/workflows');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page.getByRole('button', { name: 'Clone a template' }).click();
  await page.getByRole('button', { name: 'Clone Discharge clearance' }).click();
  await expect(page.getByRole('heading', { name: 'Discharge clearance' })).toBeVisible();
  await expect(page.getByText('Version 1 · DRAFT')).toBeVisible();
});

test('workflows are not reachable without the workflow permission', async ({ page }) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/admin/workflows');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Not available yet' })).toBeVisible();
});
