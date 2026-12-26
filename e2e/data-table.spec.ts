import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { readyForBaseline, shot } from './visual';

test('searches, filters and loads more with a cursor', async ({ page }) => {
  await page.goto('/ui');
  const table = page.getByRole('table', { name: 'Example patients' });
  const rows = table.locator('tbody tr');
  await expect(rows).toHaveCount(20);
  await page.getByTestId('table-demo').getByRole('button', { name: 'Load more' }).click();
  await expect(rows).toHaveCount(40);
  await page.getByTestId('table-demo').getByRole('button', { name: 'Load more' }).click();
  await expect(rows).toHaveCount(45);
  await expect(
    page.getByTestId('table-demo').getByRole('button', { name: 'Load more' }),
  ).toBeHidden();

  await page.getByTestId('table-demo').getByLabel('Search by').selectOption({ label: 'UHID' });
  await page.getByTestId('table-demo').getByLabel('Search', { exact: true }).fill('U-0007');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Test Patient 07');

  await page.getByTestId('table-demo').getByLabel('Search', { exact: true }).fill('');
  await page.getByTestId('table-demo').getByLabel('Gender').selectOption({ label: 'Female' });
  await expect(rows).toHaveCount(20);
  await page.getByTestId('table-demo').getByRole('button', { name: 'Load more' }).click();
  await expect(rows).toHaveCount(22);
});

test('selects rows by keyboard and exports them', async ({ page }) => {
  await page.goto('/ui');
  const rows = page.getByRole('table', { name: 'Example patients' }).locator('tbody tr');
  await expect(rows).toHaveCount(20);
  await rows.first().focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await expect(page.getByText('20 loaded, more available · 2 selected')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('table-opened')).toHaveText('Opened U-0002');

  const csv = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const file = await csv;
  expect(file.suggestedFilename()).toBe('patients.csv');
  const text = readFileSync(await file.path(), 'utf8');
  expect(text.charCodeAt(0)).toBe(0xfeff);
  expect(text.trim().split('\r\n')).toEqual([
    'UHID,Name,Mobile,Gender,Status,Due (₹)',
    'U-0001,Test Patient 01,9000000001,M,Billed,0',
    'U-0002,Test Patient 02,9000000002,F,Waiting,125.5',
  ]);

  const xlsx = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export XLSX' }).click();
  expect((await xlsx).suggestedFilename()).toBe('patients.xlsx');

  await page.keyboard.press('/');
  await expect(page.getByTestId('table-demo').getByLabel('Search', { exact: true })).toBeFocused();
});

test('a new search keeps one row reachable with Tab', async ({ page }) => {
  await page.goto('/ui');
  const rows = page.getByRole('table', { name: 'Example patients' }).locator('tbody tr');
  await expect(rows).toHaveCount(20);
  await rows.first().focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowDown');
  await expect(rows.nth(5)).toBeFocused();

  await page.getByTestId('table-demo').getByLabel('Search by').selectOption({ label: 'UHID' });
  await page.getByTestId('table-demo').getByLabel('Search', { exact: true }).fill('U-0007');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('tabindex', '0');
});

test('sorts by a column header, switches density and keeps the header visible', async ({
  page,
}) => {
  await page.goto('/ui');
  const table = page.getByRole('table', { name: 'Example patients' });
  const rows = table.locator('tbody tr');
  await expect(rows).toHaveCount(20);

  const due = table.getByRole('columnheader', { name: /Due/ });
  await expect(due).toHaveAttribute('aria-sort', 'none');
  await due.getByRole('button').click();
  await expect(due).toHaveAttribute('aria-sort', 'ascending');
  await due.getByRole('button').click();
  await expect(due).toHaveAttribute('aria-sort', 'descending');
  const first = Number((await rows.first().locator('td').last().textContent())?.trim());
  const second = Number((await rows.nth(1).locator('td').last().textContent())?.trim());
  expect(first).toBeGreaterThanOrEqual(second);

  const before = (await rows.first().boundingBox())?.height ?? 0;
  await page.getByTestId('table-demo').getByRole('button', { name: 'Compact rows' }).click();
  await expect(
    page.getByTestId('table-demo').getByRole('button', { name: 'Comfortable rows' }),
  ).toHaveAttribute('aria-pressed', 'true');
  const after = (await rows.first().boundingBox())?.height ?? 0;
  expect(after).toBeLessThan(before);

  await expect(table.locator('thead')).toHaveCSS('position', 'sticky');
});

test('renders 10,000 rows with virtual scroll and keeps the header in view', async ({ page }) => {
  await page.goto('/ui');
  const table = page.getByRole('table', { name: 'Example visits' });
  const rows = table.locator('tbody tr');
  await expect(rows.first()).toContainText('V-00001');
  expect(await rows.count()).toBeLessThan(100);

  const viewport = page.locator('cdk-virtual-scroll-viewport');
  await viewport.evaluate((el) => (el.scrollTop = 40 * 9000));
  await expect(table.getByText('V-09001')).toBeVisible();
  expect(await rows.count()).toBeLessThan(100);

  const head = await table.locator('thead').boundingBox();
  const box = await viewport.boundingBox();
  expect(Math.abs((head?.y ?? 0) - (box?.y ?? 0))).toBeLessThan(4);
});

test('shows status as a chip and runs a row action from the row menu', async ({ page }) => {
  await page.goto('/ui');
  const demo = page.getByTestId('table-demo');
  const first = demo.getByRole('table', { name: 'Example patients' }).locator('tbody tr').first();
  await expect(first.locator('arkaa-status-chip')).toHaveText('Billed');
  await first.getByRole('button', { name: 'Actions for U-0001' }).click();
  await page.getByRole('menuitem', { name: 'Print slip' }).click();
  await expect(demo.getByTestId('table-opened')).toHaveText('Printed U-0001');
});

test('hides and shows columns from the column chooser', async ({ page }) => {
  await page.goto('/ui');
  const demo = page.getByTestId('table-demo');
  const table = page.getByRole('table', { name: 'Example patients' });
  await expect(table.locator('tbody tr')).toHaveCount(20);
  const headers = table.locator('thead th');
  const before = await headers.count();

  await demo.getByRole('button', { name: 'Columns' }).click();
  const item = page.getByRole('menuitemcheckbox', { name: 'UHID' });
  await expect(item).toHaveAttribute('aria-checked', 'true');
  await item.click();
  await expect(headers).toHaveCount(before - 1);
  await expect(table.getByRole('columnheader', { name: 'UHID' })).toHaveCount(0);

  await demo.getByRole('button', { name: 'Columns' }).click();
  await expect(page.getByRole('menuitemcheckbox', { name: 'UHID' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await page.getByRole('menuitemcheckbox', { name: 'UHID' }).click();
  await expect(headers).toHaveCount(before);
});

interface DemoHook {
  fail: number;
  paged: boolean;
  cursors: { table: string; cursor: string | null }[];
}
declare global {
  var arkaaTableDemo: DemoHook | undefined;
}

const installHook = (page: import('@playwright/test').Page, paged = false) =>
  page.addInitScript((paged) => {
    globalThis.arkaaTableDemo = { fail: 0, paged, cursors: [] };
  }, paged);
const failNext = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    globalThis.arkaaTableDemo!.fail = 1;
    globalThis.arkaaTableDemo!.cursors = [];
  });
const cursors = (page: import('@playwright/test').Page, table: string) =>
  page.evaluate(
    (table) =>
      globalThis.arkaaTableDemo!.cursors.filter((c) => c.table === table).map((c) => c.cursor),
    table,
  );

test('a failed new search drops the old cursor and selection and retries page one', async ({
  page,
}) => {
  await installHook(page);
  await page.goto('/ui');
  const demo = page.getByTestId('table-demo');
  const rows = demo.getByRole('table', { name: 'Example patients' }).locator('tbody tr');
  await expect(rows).toHaveCount(20);
  await demo.getByRole('button', { name: 'Load more' }).click();
  await expect(rows).toHaveCount(40);
  await rows.first().focus();
  await page.keyboard.press('Space');
  await expect(demo.getByText('40 loaded, more available · 1 selected')).toBeVisible();

  await failNext(page);
  await demo.getByLabel('Search', { exact: true }).fill('Patient 0');
  await expect(demo.getByRole('alert')).toContainText('The list could not be loaded.');
  await expect(demo.getByText('0 loaded', { exact: true })).toBeVisible();
  await expect(demo.getByRole('button', { name: 'Load more' })).toBeHidden();

  await demo.getByRole('button', { name: 'Try again' }).click();
  await expect(rows).toHaveCount(9);
  expect(await cursors(page, 'patients')).toEqual([null, null]);
  await expect(demo.getByText('9 loaded', { exact: true })).toBeVisible();
});

test('a failed load more keeps the rows and retries the same cursor', async ({ page }) => {
  await installHook(page);
  await page.goto('/ui');
  const demo = page.getByTestId('table-demo');
  const rows = demo.getByRole('table', { name: 'Example patients' }).locator('tbody tr');
  await expect(rows).toHaveCount(20);

  await failNext(page);
  await demo.getByRole('button', { name: 'Load more' }).click();
  await expect(demo.getByTestId('table-load-error')).toContainText(
    'More rows could not be loaded.',
  );
  await expect(rows).toHaveCount(20);
  await demo.getByTestId('table-load-error').getByRole('button', { name: 'Try again' }).click();
  await expect(rows).toHaveCount(40);
  await expect(demo.getByTestId('table-load-error')).toBeHidden();
  expect(await cursors(page, 'patients')).toEqual(['20', '20']);
});

test('a failed load more in a virtual list shows retry and keeps the rows', async ({ page }) => {
  await installHook(page, true);
  await page.goto('/ui');
  const table = page.getByRole('table', { name: 'Example visits' });
  const section = page.locator('arkaa-virtual-table-demo');
  await expect(table.getByText('V-00001')).toBeVisible();

  await failNext(page);
  await section.getByRole('button', { name: 'Load more' }).click();
  await expect(section.getByTestId('table-load-error')).toContainText(
    'More rows could not be loaded.',
  );
  await expect(table.getByText('V-00001')).toBeVisible();
  await section.getByTestId('table-load-error').getByRole('button', { name: 'Try again' }).click();
  await expect(section.getByText('40 loaded, more available')).toBeVisible();
  expect(await cursors(page, 'visits')).toEqual(['20', '20']);
});

test('a search that matches nothing offers Clear filters, which brings every row back', async ({
  page,
}) => {
  await page.goto('/ui');
  const demo = page.getByTestId('table-demo');
  const rows = page.getByRole('table', { name: 'Example patients' }).locator('tbody tr');
  await expect(rows).toHaveCount(20);
  await demo.getByLabel('Gender').selectOption({ label: 'Female' });
  await demo.getByLabel('Search by').selectOption({ label: 'UHID' });
  await demo.getByLabel('Search', { exact: true }).fill('U-9999');
  await expect(demo.getByTestId('grid-filtered-empty')).toContainText('No matching rows');
  await demo.getByRole('button', { name: 'Clear filters' }).click();
  await expect(rows).toHaveCount(20);
  await expect(demo.getByLabel('Search', { exact: true })).toHaveValue('');
  await expect(demo.getByLabel('Gender')).toHaveValue('');
});

test('Ctrl+A selects the page and Escape clears it from a focused row', async ({ page }) => {
  await page.goto('/ui');
  const rows = page.getByRole('table', { name: 'Example patients' }).locator('tbody tr');
  await expect(rows).toHaveCount(20);
  await rows.first().focus();
  await page.keyboard.press('ControlOrMeta+a');
  await expect(page.getByText('20 loaded, more available · 20 selected')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('20 loaded, more available · 20 selected')).toBeHidden();
  await expect(rows.first()).toBeFocused();
});

for (const width of [1440, 1280, 768, 390]) {
  test(`grid filtered to nothing with Clear filters, baseline at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/ui');
    const demo = page.getByTestId('table-demo');
    const rows = page.getByRole('table', { name: 'Example patients' }).locator('tbody tr');
    await expect(rows).toHaveCount(20);
    await readyForBaseline(page);
    await demo.getByLabel('Gender').selectOption({ label: 'Female' });
    await demo.getByLabel('Search by').selectOption({ label: 'UHID' });
    await demo.getByLabel('Search', { exact: true }).fill('U-9999');
    await expect(demo.getByTestId('grid-filtered-empty')).toContainText('No matching rows');
    await demo.getByLabel('Search', { exact: true }).blur();
    await demo.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    // The viewport, not the element: at 390 px the demo's width follows its wrapped toolbar,
    // which differs by a pixel or two between hosts.
    await expect(page).toHaveScreenshot(`grid-filtered-empty-${width}.png`, shot(page));
  });
}

test('a grid switches to virtual scroll above 100 rows and keeps the header in view', async ({
  page,
}) => {
  await installHook(page, true);
  await page.goto('/ui');
  const table = page.getByRole('table', { name: 'Example visits' });
  const section = page.locator('arkaa-virtual-table-demo');
  const rows = table.locator('tbody tr');
  await expect(rows).toHaveCount(20);
  await expect(section.locator('cdk-virtual-scroll-viewport')).toHaveCount(0);
  for (let loaded = 40; loaded <= 120; loaded += 20) {
    await section.getByRole('button', { name: 'Load more' }).click();
    await expect(section.getByText(`${loaded} loaded, more available`)).toBeVisible();
  }
  const viewport = section.locator('cdk-virtual-scroll-viewport');
  await expect(viewport).toBeVisible();
  await viewport.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(table.getByText('V-00120')).toBeVisible();
  expect(await rows.count()).toBeLessThan(60);
  const head = await table.locator('thead').boundingBox();
  const box = await viewport.boundingBox();
  expect(Math.abs((head?.y ?? 0) - (box?.y ?? 0))).toBeLessThan(4);
});

test('switching to virtual scroll above 100 rows keeps the rows in view and the active row', async ({
  page,
}) => {
  await installHook(page, true);
  await page.goto('/ui');
  const table = page.getByRole('table', { name: 'Example visits' });
  const section = page.locator('arkaa-virtual-table-demo');
  for (let loaded = 40; loaded <= 100; loaded += 20) {
    await section.getByRole('button', { name: 'Load more' }).click();
    await expect(section.getByText(`${loaded} loaded, more available`)).toBeVisible();
  }
  await expect(section.locator('cdk-virtual-scroll-viewport')).toHaveCount(0);
  const scroller = section.getByTestId('grid-scroll');
  await scroller.evaluate((el) => (el.scrollTop = 1600));
  const row = table.locator('[data-row="60"]');
  await row.click();
  await expect(row).toBeFocused();
  const top = await scroller.evaluate((el) => el.scrollTop);

  // Enter on the focused row is not a load: use the pointer on Load more, then come back.
  await section.getByRole('button', { name: 'Load more' }).click();
  await expect(section.getByText('120 loaded, more available')).toBeVisible();
  const viewport = section.locator('cdk-virtual-scroll-viewport');
  await expect(viewport).toBeVisible();
  // Virtual rows have a fixed height, so the offset itself may differ; the rows in view do not.
  expect(top).toBeGreaterThan(1000);
  const kept = table.locator('[data-row="60"]');
  await expect(kept).toHaveAttribute('tabindex', '0');
  // The same row is still in view inside the grid.
  await expect
    .poll(async () => {
      const area = (await viewport.boundingBox())!;
      const shown = (await kept.boundingBox())!;
      return shown.y >= area.y && shown.y + shown.height <= area.y + area.height;
    })
    .toBe(true);
});

test('a row focused when the grid switches to virtual scroll keeps the focus', async ({ page }) => {
  await installHook(page, true);
  await page.goto('/ui');
  const table = page.getByRole('table', { name: 'Example visits' });
  const section = page.locator('arkaa-virtual-table-demo');
  for (let loaded = 40; loaded <= 100; loaded += 20) {
    await section.getByRole('button', { name: 'Load more' }).click();
    await expect(section.getByText(`${loaded} loaded, more available`)).toBeVisible();
  }
  const row = table.locator('[data-row="70"]');
  await row.scrollIntoViewIfNeeded();
  await row.click();
  // Load the next page while the row keeps the focus (as a screen's own "load more" would).
  await section
    .getByRole('button', { name: 'Load more' })
    .evaluate((button: HTMLButtonElement) => button.click());
  await expect(section.getByText('120 loaded, more available')).toBeVisible();
  await expect(section.locator('cdk-virtual-scroll-viewport')).toBeVisible();
  await expect(table.locator('[data-row="70"]')).toBeFocused();
});
