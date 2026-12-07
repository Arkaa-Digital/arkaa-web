import { expect, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';

test('adds a ward, a room and a bed, then blocks the bed with a reason', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Wards and beds' })
    .click();
  await expect(page.getByRole('heading', { name: 'Wards and beds', level: 1 })).toBeVisible();
  await expect(page.getByText('Deactivation available later')).toBeVisible();

  await page.getByRole('button', { name: 'Add ward' }).click();
  await page.getByLabel('Ward code').fill('icu-1');
  await page.getByLabel('Ward name').fill('ICU One');
  await page.getByLabel('Ward type').selectOption('ICU');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status')).toHaveText('Ward saved.');
  const ward = page.getByRole('article', { name: 'ICU One' });

  await ward.getByRole('button', { name: 'Add room' }).click();
  await page.getByLabel('Room number').fill('i1');
  await page.getByLabel('Room category').selectOption('ICU');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(ward).toContainText('Room I1 (ICU)');

  await ward.getByRole('button', { name: 'Add bed' }).click();
  await page.getByLabel('Bed number').fill('i1-a');
  await page.getByLabel('Bed class (tariff)').selectOption('ICU');
  await page.getByRole('combobox', { name: 'Room', exact: true }).selectOption({ label: 'I1' });
  await page.getByRole('button', { name: 'Save' }).click();
  const bed = ward.getByRole('listitem', { name: 'Bed I1-A' });
  await expect(bed).toContainText('ACTIVE');

  await bed.getByRole('button', { name: 'Block' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText(
    'Enter a reason (up to 200 characters)',
  );
  await page.getByLabel('Reason').fill('Oxygen line repair');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status')).toHaveText('Bed I1-A is blocked.');
  await expect(bed).toContainText('BLOCKED: Oxygen line repair');
  await expect(bed.getByRole('button', { name: 'Return to active' })).toBeVisible();
});

test('departments list the facility departments and add one', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Departments' })
    .click();
  const table = page.getByRole('table', { name: 'Departments' });
  await expect(table.getByRole('row', { name: /GEN-MED/ })).toContainText('CC-100 Medicine');
  await page.getByRole('button', { name: 'Add department' }).click();
  await page.getByLabel('Department code').fill('card');
  await page.getByLabel('Department name').fill('Cardiology');
  await page.getByLabel('Cost centre').selectOption({ label: 'CC-100 Medicine' });
  await page.getByRole('button', { name: 'Save department' }).click();
  await expect(page.getByRole('status')).toHaveText('Department CARD saved.');
  await expect(table.getByRole('row', { name: /CARD/ })).toContainText('Cardiology');
});
