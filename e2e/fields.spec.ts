import { expect, test } from '@playwright/test';

const form = (page: import('@playwright/test').Page) =>
  page.getByRole('form', { name: 'Field examples' });
const values = async (page: import('@playwright/test').Page) =>
  JSON.parse((await page.getByTestId('field-values').textContent()) ?? '{}');

test('digit fields keep only digits, validate length and mask the ID', async ({ page }) => {
  await page.goto('/ui');
  const mobile = form(page).getByLabel('Primary mobile');
  await mobile.fill('98765-4321');
  await mobile.blur();
  await expect(page.getByText('Enter a 10-digit mobile number')).toBeVisible();
  await expect(mobile).toHaveAttribute('aria-invalid', 'true');
  await mobile.fill('9876543210');
  await mobile.blur();
  await expect(page.getByText('Enter a 10-digit mobile number')).toBeHidden();

  const aadhaar = form(page).getByLabel('Aadhaar number');
  await aadhaar.fill('1234 5678 9012');
  await aadhaar.blur();
  await expect(aadhaar).toHaveValue('XXXX XXXX 9012');
  await expect.poll(async () => (await values(page)).aadhaar).toBe('123456789012');
  await aadhaar.focus();
  await expect(aadhaar).toHaveValue('123456789012');
});

test('date of birth and age fill each other', async ({ page }) => {
  await page.goto('/ui');
  await form(page).getByLabel('Date of birth', { exact: true }).fill('1990-06-20');
  await expect(form(page).getByLabel('Years')).toHaveValue('36');
  await expect(form(page).getByLabel('Months')).toHaveValue('5');
  await expect(form(page).getByLabel('Days')).toHaveValue('15');

  await form(page).getByLabel('Years').fill('40');
  await expect(page.getByText('Estimated from age')).toBeVisible();
  await expect
    .poll(async () => (await values(page)).age)
    .toMatchObject({
      dateOfBirth: '1986-06-20',
      years: 40,
      estimated: true,
    });

  await form(page).getByLabel('Months').fill('12');
  await form(page).getByLabel('Months').blur();
  await expect(page.getByRole('alert')).toHaveText('Age in months must be 0 to 11');
});

test('captures a square JPEG photo of at most 200 KB from the camera', async ({ page }) => {
  await page.goto('/ui');
  await page.getByRole('button', { name: 'Use camera' }).click();
  await expect(form(page).getByLabel('Camera preview')).toBeVisible();
  await page.waitForFunction(() => (document.querySelector('video')?.videoWidth ?? 0) > 0);
  await page.getByRole('button', { name: 'Capture' }).click();
  await expect(page.getByRole('img', { name: 'Patient photo' })).toBeVisible();
  const photo = (await values(page)).photo;
  expect(photo).toMatchObject({ name: 'photo.jpg', type: 'image/jpeg' });
  expect(photo.size).toBeLessThanOrEqual(200 * 1024);

  await page.locator('input[accept="image/jpeg"]').setInputFiles({
    name: 'scan.png',
    mimeType: 'image/png',
    buffer: Buffer.from('png'),
  });
  await expect(page.getByRole('alert')).toHaveText('Upload a JPEG photo');
});

test('adds document rows with type and size limits', async ({ page }) => {
  await page.goto('/ui');
  await page.getByRole('button', { name: 'Add document' }).click();
  const row = page.getByRole('group', { name: 'Document 1' });
  await row.getByLabel('Document name').fill('Referral letter');
  await row.getByLabel('Document type').selectOption({ label: 'MLC Document' });
  await row.getByLabel('File').setInputFiles({
    name: 'huge.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.alloc(3 * 1024 * 1024),
  });
  await expect(page.getByRole('alert')).toHaveText('huge.pdf: larger than 2048 KB');
  await row.getByLabel('File').setInputFiles({
    name: 'referral.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 synthetic'),
  });
  await expect(row.getByRole('link', { name: 'Preview' })).toBeVisible();
  expect((await values(page)).documents).toEqual([
    {
      documentName: 'Referral letter',
      documentType: 'MLC',
      documentNumber: '',
      file: { name: 'referral.pdf', type: 'application/pdf', size: 18 },
    },
  ]);
  await page.getByRole('button', { name: 'Remove document 1' }).click();
  await expect.poll(async () => (await values(page)).documents).toEqual([]);
});

test('keeps focus in a document row while typing', async ({ page }) => {
  await page.goto('/ui');
  await page.getByRole('button', { name: 'Add document' }).click();
  await page.getByRole('button', { name: 'Add document' }).click();
  const second = page.getByRole('group', { name: 'Document 2' }).getByLabel('Document name');
  await second.click();
  await second.pressSequentially('Discharge summary');
  await expect(second).toBeFocused();
  await expect(second).toHaveValue('Discharge summary');
  const number = page.getByRole('group', { name: 'Document 1' }).getByLabel('Document number');
  await number.click();
  await number.pressSequentially('REF-42');
  await expect(number).toHaveValue('REF-42');
  await page.getByRole('button', { name: 'Remove document 1' }).click();
  await expect(
    page.getByRole('group', { name: 'Document 1' }).getByLabel('Document name'),
  ).toHaveValue('Discharge summary');
});
