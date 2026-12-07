import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('creates a number series and sees it listed; a used pattern is read-only', async ({
  page,
}) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Number series' })
    .click();
  await expect(page.getByRole('heading', { name: 'Number series', level: 1 })).toBeVisible();
  const table = page.getByRole('table', { name: 'Number series' });
  await expect(table.getByRole('row', { name: /UHID/ })).toContainText('UH00000042');

  await page.getByRole('button', { name: 'Add series' }).click();
  await page.getByLabel('Series code').fill('opd');
  await page.getByLabel('Owning module').fill('OPD');
  await page.getByLabel('Pattern').fill('OP-{YY}-{SEQ:6}');
  await page.getByRole('button', { name: 'Save series' }).click();
  await expect(page.getByRole('status')).toHaveText('Series OPD saved.');
  await expect(table.getByRole('row', { name: /OPD/ })).toContainText('OP-{YY}-{SEQ:6}');

  await table.getByRole('row', { name: /UHID/ }).getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByRole('dialog')).toContainText('The pattern is read-only');
});
