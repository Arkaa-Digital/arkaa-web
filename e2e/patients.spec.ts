import { expect, test } from '@playwright/test';
import { expectAccessible, readyForBaseline, shot } from './visual';
import { mockKeycloak } from './keycloak-mock';

test('front office registers a patient and is warned about a possible existing patient', async ({
  page,
}) => {
  await mockKeycloak(page, 'front-office');
  await page.goto('/patients');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('table', { name: 'Patients' })).toContainText('Imran Shaikh');
  await expect(
    page.getByRole('row').filter({ hasText: 'Sunita Pawar' }).getByText('No email'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Register patient' }).click();
  const drawer = page.getByRole('dialog', { name: 'Register patient' });
  await drawer.getByLabel('First name').fill('Imran');
  await drawer.getByLabel('Last name').fill('Shaikh');
  await drawer.getByLabel('Age', { exact: true }).fill('58');
  await drawer.getByLabel('Gender').selectOption({ label: 'Male' });
  await drawer.getByLabel('Primary mobile').fill('9900000043');
  await drawer.getByRole('button', { name: 'Register patient' }).click();
  await expect(drawer.getByRole('alert')).toContainText(
    'UHID 100322, Imran Shaikh, 58 Y / M has the same mobile number.',
  );
  await drawer.getByRole('button', { name: 'Register patient' }).click();
  await expect(page.getByText('Imran registered with UHID 100357')).toBeVisible();
});

test('staff without the registration permission see the list read-only', async ({ page }) => {
  await mockKeycloak(page, 'nurse');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('link', { name: 'Patients' })).toHaveCount(0);
});

test('opens a patient record with the mobile number masked', async ({ page }) => {
  await mockKeycloak(page, 'front-office');
  await page.goto('/patients');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  const table = page.getByRole('table', { name: 'Patients' });
  await expect(table).toContainText('Imran Shaikh');
  await table.getByRole('row').filter({ hasText: 'Imran Shaikh' }).dblclick();
  await expect(page).toHaveURL(/\/patients\/p-100322$/);
  await expect(page.getByRole('heading', { name: 'Imran Shaikh', level: 1 })).toBeVisible();
  await expect(page.getByText('UHID 100322 · 58 Y / M')).toBeVisible();
  await expect(page.getByText('99XXXXXX43')).toBeVisible();
  await expect(page.getByText('9900000043')).toHaveCount(0);
});

for (const [width, height] of [
  [1440, 900],
  [768, 900],
  [390, 844],
] as const) {
  test(`patients list visual baseline at ${width} px (DOC-007 12)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockKeycloak(page, 'front-office');
    await page.goto('/patients');
    await page.getByRole('button', { name: 'Main Hospital' }).click();
    await expect(page.getByRole('table', { name: 'Patients' })).toContainText('Imran Shaikh');
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`patients-${width}.png`, shot(page));
    await expectAccessible(page);
  });

  test(`register patient drawer visual baseline at ${width} px (DOC-007 12b)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockKeycloak(page, 'front-office');
    await page.goto('/patients');
    await page.getByRole('button', { name: 'Main Hospital' }).click();
    await page.getByRole('button', { name: 'Register patient' }).click();
    await expect(page.getByRole('dialog', { name: 'Register patient' })).toBeVisible();
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`register-patient-${width}.png`, shot(page));
    await expectAccessible(page);
  });

  test(`patient details visual baseline at ${width} px (DOC-007 12c)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockKeycloak(page, 'front-office');
    await page.goto('/patients/p-100322');
    await page.getByRole('button', { name: 'Main Hospital' }).click();
    await expect(page.getByRole('heading', { name: 'Imran Shaikh', level: 1 })).toBeVisible();
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`patient-details-${width}.png`, shot(page));
    await expectAccessible(page);
  });
}
