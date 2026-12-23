import { expect, type Page, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';
import { expectAccessible, readyForBaseline, shot } from './visual';

/** A billing officer who also leads the front desk: the three tasks of DOC-007 08f. */
async function openMyTasks(page: Page) {
  await mockKeycloak(page, 'billing-manager', ['front-office']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  const phone = (page.viewportSize()?.width ?? 1440) <= 640;
  if (phone) {
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await page
      .getByRole('region', { name: 'Navigation' })
      .getByRole('link', { name: 'My tasks' })
      .click();
  } else {
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'My tasks' })
      .click();
  }
  await expect(page.getByRole('heading', { name: 'My tasks', level: 1 })).toBeVisible();
  return page.getByRole('table', { name: 'My tasks' });
}

test('approves a discount from the drawer; a rejection needs a comment', async ({ page }) => {
  const table = await openMyTasks(page);
  const rows = table.locator('tbody tr');
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('Approve registration');
  await expect(rows.first()).toContainText('Overdue');
  await expect(table).toContainText('Billing officer');
  await expect(table).toContainText('Assigned to you');
  await expect(table).not.toContainText('OPEN');
  await expect(table).not.toContainText('billing-manager');
  await page
    .getByRole('group', { name: 'Tasks' })
    .getByRole('button', { name: /^Overdue/ })
    .click();
  await expect(rows).toHaveCount(1);
  await page.getByRole('group', { name: 'Tasks' }).getByRole('button', { name: /^Open/ }).click();
  await rows.filter({ hasText: 'Approve discount of 15%' }).dblclick();
  const drawer = page.getByRole('dialog');
  await expect(drawer).toContainText('15% (₹ 630)');
  await drawer.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'comment' })).toHaveText(
    'Add a comment to reject a task',
  );
  await drawer.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'approved' })).toHaveText(
    'Approve discount of 15%: approved.',
  );
  await expect(rows).toHaveCount(2);
});

for (const [width, height] of [
  [1440, 900],
  [768, 900],
  [390, 844],
] as const) {
  test(`my tasks visual baseline at ${width} px (DOC-007 08f)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const table = await openMyTasks(page);
    await expect(table.locator('tbody tr')).toHaveCount(3);
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`my-tasks-${width}.png`, shot(page));
    await expectAccessible(page);
  });

  test(`my tasks approval drawer baseline at ${width} px (DOC-007 08g)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const table = await openMyTasks(page);
    await table.locator('tbody tr').filter({ hasText: 'Approve discount of 15%' }).dblclick();
    await expect(page.getByRole('dialog')).toContainText('15% (₹ 630)');
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`my-tasks-approve-${width}.png`, shot(page));
    await expectAccessible(page);
  });
}
