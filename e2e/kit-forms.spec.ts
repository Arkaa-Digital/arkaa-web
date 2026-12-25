import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { readyForBaseline, shot } from './visual';

/** WEB-033: the form controls gallery with one density and theme class on <html>. */
async function openForms(page: Page, classes: string[] = ['arkaa-compact']) {
  await page.goto('/kit/forms');
  await expect(page.getByRole('heading', { name: 'Form controls' })).toBeVisible();
  await page.evaluate((names) => {
    const root = document.documentElement;
    root.classList.remove('arkaa-compact', 'arkaa-comfortable', 'arkaa-text-large', 'arkaa-dark');
    root.classList.add(...names);
  }, classes);
  await readyForBaseline(page);
}

const style = (page: Page, label: string, property: string) =>
  page
    .getByLabel(label, { exact: true })
    .evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), property);

test('focus draws the primary border and a 3 px ring within 120 ms without moving the field', async ({
  page,
}) => {
  await openForms(page);
  const field = page.getByLabel('Filled', { exact: true });
  const before = await field.boundingBox();
  const primary = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim(),
  );
  expect(await style(page, 'Filled', 'transition-duration')).toMatch(/^0\.12s(, 0\.12s)?$/);
  await field.click();
  await page.waitForTimeout(200);
  const ring = await style(page, 'Filled', 'box-shadow');
  expect(ring).toMatch(/0px 0px 0px 3px/);
  expect(await style(page, 'Filled', 'outline-style')).toBe('none');
  const border = await style(page, 'Filled', 'border-top-color');
  const expected = await page.evaluate((hex) => {
    const probe = document.createElement('span');
    probe.style.color = hex;
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, primary);
  expect(border).toBe(expected);
  expect(await field.boundingBox()).toEqual(before);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  expect(await field.boundingBox()).toEqual(before);
});

test('a required field left empty shows the error ring and an announced message', async ({
  page,
}) => {
  await openForms(page);
  const field = page.getByRole('textbox', { name: 'Date of visit', exact: true });
  await field.click();
  await field.blur();
  const message = page.getByRole('alert').filter({ hasText: 'Enter date of visit' });
  await expect(message).toBeVisible();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  const describedBy = await field.getAttribute('aria-describedby');
  expect(describedBy).toBeTruthy();
  await expect(page.locator(`#${describedBy}`)).toHaveText('Enter date of visit');
  await expect
    .poll(() => field.evaluate((el) => getComputedStyle(el).boxShadow), { timeout: 1000 })
    .toMatch(/0px 0px 0px 3px/);
});

test('typing 05122026 in a date field shows 05-12-2026 and holds 2026-12-05', async ({ page }) => {
  await openForms(page);
  const field = page.getByRole('textbox', { name: 'Date of visit', exact: true });
  await field.pressSequentially('05122026');
  await expect(field).toHaveValue('05-12-2026');
  await field.blur();
  await expect(page.getByRole('alert')).toHaveCount(1);
  await expect(field).not.toHaveAttribute('aria-invalid', 'true');
});

test('the calendar opens from the field, moves by keyboard and Today fills the field', async ({
  page,
}) => {
  await openForms(page);
  const field = page.getByRole('textbox', { name: 'Date of visit', exact: true });
  await field.fill('');
  await field.pressSequentially('05122026');
  await page.getByRole('button', { name: 'Choose date of visit' }).click();
  const calendar = page.getByRole('dialog', { name: 'Choose date of visit' });
  await expect(calendar).toBeVisible();
  await expect(calendar.getByText('December 2026')).toBeVisible();
  await expect(page.locator('[data-iso="2026-12-05"]')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(calendar).toBeHidden();
  await expect(field).toHaveValue('06-12-2026');
  await expect(field).toBeFocused();
  await page.keyboard.press('Alt+ArrowDown');
  await calendar.getByRole('button', { name: 'Today' }).click();
  const today = await page.evaluate(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${now.getFullYear()}`;
  });
  await expect(field).toHaveValue(today);
  await page.keyboard.press('Alt+ArrowDown');
  await page.keyboard.press('Escape');
  await expect(calendar).toBeHidden();
  await expect(field).toBeFocused();
});

test('an amount shows Indian grouping and refuses three decimals', async ({ page }) => {
  await openForms(page);
  const amount = page.getByLabel('Amount (INR)');
  await expect(amount).toHaveValue('12,34,567.50');
  await amount.fill('250000');
  await amount.blur();
  await expect(amount).toHaveValue('2,50,000.00');
  await amount.fill('1.005');
  await amount.blur();
  await expect(page.getByRole('alert').filter({ hasText: 'up to two decimals' })).toBeVisible();
});

test('read-only fields keep the edit layout without a border', async ({ page }) => {
  await openForms(page);
  const filled = await page.getByLabel('Filled', { exact: true }).boundingBox();
  const readOnly = await page.getByLabel('Read-only', { exact: true }).boundingBox();
  expect(readOnly?.height).toBe(filled?.height);
  expect(await style(page, 'Read-only', 'border-top-color')).toBe('rgba(0, 0, 0, 0)');
  await page.getByLabel('Number', { exact: true }).focus();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByLabel('Read-only', { exact: true })).toBeFocused();
  expect(await style(page, 'Read-only', 'outline-style')).toBe('solid');
  expect(await style(page, 'Read-only', 'outline-width')).toBe('2px');
});

test('controls follow the density: 32 px compact, 36 px comfortable', async ({ page }) => {
  await openForms(page, ['arkaa-compact']);
  expect((await page.getByLabel('Filled', { exact: true }).boundingBox())?.height).toBe(32);
  await openForms(page, ['arkaa-comfortable']);
  expect((await page.getByLabel('Filled', { exact: true }).boundingBox())?.height).toBe(36);
});

test('typing "car" in a select with 40 options filters the list and Enter picks', async ({
  page,
}) => {
  await openForms(page);
  const department = page.getByRole('combobox', { name: 'Department' });
  await expect(department).toHaveText('Cardiology');
  await department.focus();
  await page.keyboard.type('car');
  const search = page.getByRole('combobox', { name: 'Search department' });
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('car');
  const list = page.getByRole('listbox', { name: 'Department' });
  await expect(list.getByRole('option')).toHaveText([
    'Cardiac surgery',
    'Cardiology',
    'Intensive care',
    'Paediatric cardiology',
  ]);
  await expect(list.getByRole('option').first()).toHaveCSS('height', '32px');
  await page.keyboard.press('Enter');
  await expect(list).toBeHidden();
  await expect(department).toHaveText('Cardiac surgery');
  await expect(department).toBeFocused();
  await page.keyboard.type('onc');
  await expect(search).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(list).toBeHidden();
  await expect(page.getByRole('combobox', { name: 'Clinics' })).toBeFocused();
});

test('a short select moves by arrow keys and first letter, skipping disabled options', async ({
  page,
}) => {
  await openForms(page);
  const gender = page.getByRole('combobox', { name: 'Gender' });
  await gender.click();
  const list = page.getByRole('listbox', { name: 'Gender' });
  await expect(list.getByRole('option')).toHaveCount(4);
  await expect(page.getByRole('combobox', { name: 'Search gender' })).toHaveCount(0);
  await page.keyboard.press('o');
  await page.keyboard.press('Enter');
  await expect(gender).toHaveText('Other');
  await page.keyboard.press('ArrowDown');
  await expect(list.getByRole('option', { name: 'Not known' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  // Other is the last enabled option: the next one down skips Not known and wraps to Female.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(gender).toHaveText('Female');
});

test('a multi-select shows its choices as chips and toggles them', async ({ page }) => {
  await openForms(page);
  const clinics = page.getByRole('combobox', { name: 'Clinics' });
  await expect(clinics).toHaveText(/General medicine\s*Dental/);
  await clinics.click();
  const list = page.getByRole('listbox', { name: 'Clinics' });
  await expect(list).toHaveAttribute('aria-multiselectable', 'true');
  await list.getByRole('option', { name: 'Eye' }).click();
  await list.getByRole('option', { name: 'Dental' }).click();
  await page.keyboard.press('Escape');
  await expect(clinics).toHaveText(/General medicine\s*Eye/);
});

test('a busy button keeps its width and a second click does nothing', async ({ page }) => {
  await openForms(page);
  const save = page.getByRole('button', { name: 'Save changes' });
  const before = await save.boundingBox();
  // A double click starts the action once.
  await save.dblclick();
  await expect(save).toHaveAttribute('aria-busy', 'true');
  expect((await save.boundingBox())?.width).toBe(before?.width);
  await save.click({ force: true });
  await save.press('Enter');
  await expect(page.getByText('Saved 1 times')).toBeVisible();
  await expect(save).not.toHaveAttribute('aria-busy', 'true', { timeout: 5000 });
  await save.click();
  await expect(page.getByText('Saved 2 times')).toBeVisible();
});

test('buttons are 32 px, small ones 28 px; checkboxes are 16 px with a 32 px row', async ({
  page,
}) => {
  await openForms(page);
  const height = async (name: string) =>
    (await page.getByRole('button', { name, exact: true }).boundingBox())?.height;
  expect(await height('Primary')).toBe(32);
  expect(await height('Small primary')).toBe(28);
  expect(await height('Refresh')).toBe(32);
  const box = page.getByRole('checkbox', { name: 'Checked', exact: true });
  expect((await box.boundingBox())?.height).toBe(16);
  const row = page.locator('label').filter({ has: box });
  expect((await row.boundingBox())?.height).toBeGreaterThanOrEqual(32);
  await row.getByText('Checked', { exact: true }).click();
  await expect(box).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Some selected' })).toHaveJSProperty(
    'indeterminate',
    true,
  );
});

test('the switch is 32 x 18 px and the search field clears', async ({ page }) => {
  await openForms(page);
  const alerts = page.getByRole('switch', { name: 'Email alerts' });
  const box = await alerts.boundingBox();
  expect([box?.width, box?.height]).toEqual([32, 18]);
  await alerts.click();
  await expect(alerts).toHaveAttribute('aria-checked', 'false');
  const search = page.getByRole('searchbox', { name: 'Search patients' });
  await search.fill('Asha');
  await page.getByRole('button', { name: 'Clear search' }).press('Enter');
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
});

for (const theme of ['light', 'dark']) {
  test(`every control state meets WCAG 2.2 AA in the ${theme} theme`, async ({ page }) => {
    await openForms(page, ['arkaa-compact', ...(theme === 'dark' ? ['arkaa-dark'] : [])]);
    await page.getByLabel('Filled', { exact: true }).focus();
    const result = await new AxeBuilder({ page })
      .include('arkaa-kit-forms')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });
}

const BASELINES: [number, string, string][] = [
  [1440, 'compact', 'light'],
  [1280, 'compact', 'light'],
  [768, 'compact', 'light'],
  [390, 'compact', 'light'],
  [1440, 'comfortable', 'light'],
  [1440, 'compact', 'dark'],
];
for (const [width, density, theme] of BASELINES) {
  test(`form controls baseline at ${width} px, ${density}, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openForms(page, [`arkaa-${density}`, ...(theme === 'dark' ? ['arkaa-dark'] : [])]);
    await expect(page).toHaveScreenshot(`forms-${width}-${density}-${theme}.png`, {
      fullPage: true,
      ...shot(page),
    });
  });
}

test('select list baseline, open with a search at 1440 px', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openForms(page);
  await page.getByRole('combobox', { name: 'Department' }).focus();
  await page.keyboard.type('car');
  await expect(page.getByRole('listbox', { name: 'Department' }).getByRole('option')).toHaveCount(
    4,
  );
  await expect(page).toHaveScreenshot('forms-select-open-1440.png', shot(page));
});
