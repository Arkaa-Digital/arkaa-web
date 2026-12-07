import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('opens a failed run, sees masked patient data and retries it', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Run monitor' })
    .click();
  await expect(page.getByRole('heading', { name: 'Run monitor', level: 1 })).toBeVisible();
  await page.getByLabel('Status').selectOption('FAILED');
  const runs = page.getByRole('table', { name: 'Workflow runs' });
  await expect(runs.getByRole('row')).toHaveCount(2);
  await runs
    .getByRole('row', { name: /Discharge summary export/ })
    .getByRole('button')
    .click();
  const drawer = page.getByRole('dialog');
  await expect(drawer).toContainText('Archive endpoint did not answer');
  await expect(drawer).not.toContainText('Synthetic Patient');
  await drawer.getByRole('button', { name: 'Retry run' }).click();
  await expect(page.getByRole('status')).toHaveText('Run run-2 retried (attempt 2).');
});
