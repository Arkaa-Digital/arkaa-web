import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('a nurse completes a task from the role inbox', async ({ page }) => {
  await mockKeycloak(page, 'nurse');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'My tasks' })
    .click();
  const tasks = page.getByRole('table', { name: 'My tasks' });
  const row = tasks.getByRole('row', { name: /Review medication list/ });
  await row.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByRole('status')).toHaveText('Add a comment to reject a task');
  await row.getByLabel('Comment for Review medication list').fill('Checked');
  await row.getByRole('button', { name: 'Complete' }).click();
  await expect(page.getByRole('status')).toHaveText('Review medication list: completed.');
  await expect(tasks.getByRole('row', { name: /Review medication list/ })).toHaveCount(0);
});
