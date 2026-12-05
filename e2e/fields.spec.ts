import { expect, test } from '@playwright/test';

const values = async (page: import('@playwright/test').Page) =>
  JSON.parse((await page.getByTestId('field-values').textContent()) ?? '{}');

test('digit fields keep only digits, validate length and mask the ID', async ({ page }) => {
  await page.goto('/ui');
  const mobile = page.getByLabel('Primary mobile');
  await mobile.fill('98765-4321');
  await mobile.blur();
  await expect(page.getByText('Enter a 10-digit mobile number')).toBeVisible();
  await expect(mobile).toHaveAttribute('aria-invalid', 'true');
  await mobile.fill('9876543210');
  await mobile.blur();
  await expect(page.getByText('Enter a 10-digit mobile number')).toBeHidden();

  const aadhaar = page.getByLabel('Aadhaar number');
  await aadhaar.fill('1234 5678 9012');
  await aadhaar.blur();
  await expect(aadhaar).toHaveValue('XXXX XXXX 9012');
  expect((await values(page)).aadhaar).toBe('123456789012');
  await aadhaar.focus();
  await expect(aadhaar).toHaveValue('123456789012');
});

test('date of birth and age fill each other', async ({ page }) => {
  await page.goto('/ui');
  await page.getByLabel('Date of birth', { exact: true }).fill('1990-06-20');
  await expect(page.getByLabel('Years')).toHaveValue('36');
  await expect(page.getByLabel('Months')).toHaveValue('5');
  await expect(page.getByLabel('Days')).toHaveValue('15');

  await page.getByLabel('Years').fill('40');
  await expect(page.getByText('Estimated from age')).toBeVisible();
  expect((await values(page)).age).toMatchObject({
    dateOfBirth: '1986-06-20',
    years: 40,
    estimated: true,
  });

  await page.getByLabel('Months').fill('12');
  await page.getByLabel('Months').blur();
  await expect(page.getByRole('alert')).toHaveText('Age in months must be 0 to 11');
});
