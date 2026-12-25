import { expect, type Page, test } from '@playwright/test';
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
  const banner = page.getByRole('region', { name: 'Patient Imran Shaikh' });
  await expect(banner).toContainText('UHID 100322');
  await expect(banner).toContainText('58 Y / M');
  await expect(banner.getByText('99XXXXXX43')).toBeVisible();
  await expect(page.getByText('9900000043')).toHaveCount(0);
});

test('staff without the print permission see no print actions (AC-PAT1-05)', async ({ page }) => {
  await mockKeycloak(page, 'medical-records');
  await page.goto('/patients/p-100322');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('region', { name: 'Patient Imran Shaikh' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'More actions' })).toHaveCount(0);
});

test('breadcrumbs lead straight to the banner, with no title repeating the name (DOC-007 12f)', async ({
  page,
}) => {
  await mockKeycloak(page, 'front-office');
  await page.goto('/patients/p-100322');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('region', { name: 'Patient Imran Shaikh' })).toBeVisible();
  // The heading stays for assistive technology only.
  await expect(page.getByRole('heading', { name: 'Imran Shaikh', level: 1 })).toHaveClass(
    /sr-only/,
  );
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

  test(`patient actions menu visual baseline at ${width} px (DOC-007 12f)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockKeycloak(page, 'front-office');
    await page.goto('/patients/p-100322');
    await page.getByRole('button', { name: 'Main Hospital' }).click();
    await page.getByRole('button', { name: 'More actions' }).click();
    await expect(page.getByRole('menuitem', { name: 'Print card' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Print slip' })).toBeVisible();
    // The open menu stays fully on screen, measured by its rendered width.
    const menu = await page.getByRole('menu').boundingBox();
    expect(menu?.x).toBeGreaterThanOrEqual(0);
    expect((menu?.x ?? 0) + (menu?.width ?? 0)).toBeLessThanOrEqual(width);
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`patient-actions-menu-${width}.png`, shot(page));
    await expectAccessible(page);
  });

  test(`reprint registration card at ${width} px (DOC-007 12h, AC-PAT1-04)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockKeycloak(page, 'front-office');
    await page.goto('/patients/p-100322');
    await page.getByRole('button', { name: 'Main Hospital' }).click();
    // Prints carry a fixed date so the baseline does not change from day to day.
    await page.clock.setFixedTime(new Date('2026-12-19T04:01:00Z'));
    const print = async (item: string) => {
      await page.getByRole('button', { name: 'More actions' }).click();
      await page.getByRole('menuitem', { name: item }).click();
    };
    await print('Print card');
    await page.getByRole('tab', { name: 'Printed documents' }).click();
    await expect(page.getByRole('cell', { name: 'Original' })).toBeVisible();
    await print('Reprint card');
    const dialog = page.getByRole('dialog', { name: 'Reprint registration card' });
    await expect(dialog).toContainText('This will be reprint 1.');
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`reprint-card-${width}.png`, shot(page));
    await expectAccessible(page);
    await dialog.getByRole('button', { name: 'Reprint card' }).click();
    await expect(dialog.getByRole('alert')).toHaveText('Choose a reason for the reprint.');
    await dialog.getByRole('radio', { name: 'Other' }).check();
    await dialog.getByRole('button', { name: 'Reprint card' }).click();
    await expect(dialog.getByRole('alert')).toHaveText(
      'Describe the reason in at least 5 characters.',
    );
    await dialog.getByRole('radio', { name: 'Lost' }).check();
    await dialog.getByRole('button', { name: 'Reprint card' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('cell', { name: 'Reprint 1' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Lost' })).toBeVisible();
  });
}

const IMPORT_FILE = {
  name: 'legacy-patients-dec.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from(
    [
      'First name,Last name,Gender,Date of birth,Age,Primary mobile,Email,Blood group,Pincode',
      'Kavya,Rao,Female,10/05/1994,,9876543210,,O+,411001',
      'Nilesh,More,Male,,33,987654321,,,',
      'Asha,Kale,,,40,9876500002,,,',
      'Ritu,Jain,Female,31/02/1979,,9876500003,,,',
      'Om,Patil,Male,,25,9876500004,,,4110',
      'Imran,Shaikh,Male,,58,9900000043,,,',
    ].join('\n'),
  ),
};

async function openImportReview(page: Page) {
  await mockKeycloak(page, 'medical-records');
  await page.goto('/patients');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('table', { name: 'Patients' })).toContainText('Imran Shaikh');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: 'Import patients' });
  await drawer.getByRole('button', { name: 'Next' }).click();
  await drawer.getByLabel('CSV file').setInputFiles(IMPORT_FILE);
  // Rows loaded, not the loading placeholder, before any check or screenshot.
  await expect(drawer.getByRole('table', { name: 'Rows not imported' })).toContainText(
    'Matches an existing patient; not imported',
  );
  return drawer;
}

test('finds a patient by the full ABHA number only, never listing the number', async ({ page }) => {
  await mockKeycloak(page, 'front-office');
  await page.goto('/patients');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  const table = page.getByRole('table', { name: 'Patients' });
  await expect(table).toContainText('Imran Shaikh');
  await page.getByRole('combobox', { name: 'Search by' }).first().selectOption('ABHA number');
  const search = page.getByRole('searchbox', { name: 'Search Patients' }).first();
  await search.fill('91-1234-5678-901');
  await expect(table.getByRole('row').filter({ hasText: 'Imran Shaikh' })).toHaveCount(0);
  await search.fill('91-1234-5678-9012');
  await expect(table.getByRole('row').filter({ hasText: 'Imran Shaikh' })).toHaveCount(1);
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table).not.toContainText('5678');
});

test('medical records imports only the ready rows after confirming the report', async ({
  page,
}) => {
  const drawer = await openImportReview(page);
  await expect(drawer.getByText('6 rows · 1 KB · for Main Hospital')).toBeVisible();
  const rows = drawer.getByRole('table', { name: 'Rows not imported' });
  const rowHeader = rows.getByRole('columnheader', { name: 'Row' });
  await expect(rowHeader).toHaveAttribute('aria-sort', 'ascending');
  await expect(rowHeader.locator('arkaa-icon')).toHaveClass(/rotate-180/);
  await rowHeader.getByRole('button').click();
  await expect(rowHeader).toHaveAttribute('aria-sort', 'descending');
  await expect(rowHeader.locator('arkaa-icon')).not.toHaveClass(/rotate-180/);
  await rowHeader.getByRole('button').click();
  await expect(rows).toContainText('9 digits; must be 10 digits');
  await expect(rows).toContainText('Missing; choose Male, Female or Other');
  await expect(rows).toContainText('31/02/1979 is not a date');
  await expect(rows).toContainText('Matches an existing patient; not imported');
  await expect(rows).not.toContainText('100322');
  const importButton = drawer.getByRole('button', { name: 'Import 1 patient' });
  await expect(importButton).toBeDisabled();
  await drawer
    .getByLabel('I checked the report and want to import 1 patient to Main Hospital')
    .check();
  await importButton.click();
  await expect(drawer.getByRole('status')).toHaveText('1 patient imported to Main Hospital.');
  await drawer.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('table', { name: 'Patients' })).toContainText('Kavya Rao');
});

test('front office registers patients but has no import', async ({ page }) => {
  await mockKeycloak(page, 'front-office');
  await page.goto('/patients');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('button', { name: 'Register patient' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Import', exact: true })).toHaveCount(0);
});

for (const [width, height] of [
  [1440, 900],
  [768, 900],
  [390, 844],
] as const) {
  test(`import patients review visual baseline at ${width} px (DOC-007 12d)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openImportReview(page);
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`import-patients-${width}.png`, shot(page));
    await expectAccessible(page);
  });
}
