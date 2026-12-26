import { expect, type Page, test } from '@playwright/test';
import { readyForBaseline, shot } from './visual';

// WEB-035 acceptance criteria 2-4 on the catalog grid (gridId "ui-grid-demo", synthetic rows).

/** The grid's kept choices in the device store (written a moment after a change). */
const stored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const open = indexedDB.open('arkaa-preferences', 1);
        open.onsuccess = () => {
          const get = open.result
            .transaction('preferences', 'readonly')
            .objectStore('preferences')
            .get('grid:ui-grid-demo:gallery');
          get.onsuccess = () => resolve(JSON.stringify(get.result ?? null));
          get.onerror = () => resolve('null');
        };
        open.onerror = () => resolve('null');
      }),
  );

test('A+ gives this grid 14 px text with 36 px compact rows after a reload, other grids unchanged', async ({
  page,
}) => {
  await page.goto('/ui');
  const demo = page.getByTestId('grid-demo');
  const grid = page.getByRole('table', { name: 'Example grid' });
  const other = page.getByRole('table', { name: 'Example patients' });
  await expect(grid.locator('tbody tr')).toHaveCount(20);
  await demo.getByRole('button', { name: 'Compact rows' }).click();
  await demo.getByRole('button', { name: 'Larger text' }).click();
  await expect(demo.getByRole('button', { name: 'Larger text' })).toBeDisabled();
  await expect.poll(() => stored(page)).toContain('"textStep":1');

  await page.reload();
  await expect(grid.locator('tbody tr')).toHaveCount(20);
  await demo.getByRole('button', { name: 'Compact rows' }).click();
  await expect(grid).toHaveCSS('font-size', '14px');
  const row = await grid.locator('tbody tr').first().boundingBox();
  expect(Math.round(row!.height)).toBe(36);
  await expect(other).not.toHaveCSS('font-size', '14px');
});

test('a hidden column and a widened column are kept when the user returns', async ({ page }) => {
  await page.goto('/ui');
  const demo = page.getByTestId('grid-demo');
  const grid = page.getByRole('table', { name: 'Example grid' });
  await expect(grid.locator('tbody tr')).toHaveCount(20);
  const name = grid.getByRole('columnheader', { name: 'Name' });
  const before = (await name.boundingBox())!.width;

  await demo.getByRole('button', { name: 'Columns' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Mobile' }).click();
  await expect(grid.getByRole('columnheader', { name: 'Mobile' })).toHaveCount(0);
  const handle = demo.getByTestId('resize-name');
  await handle.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect.poll(() => stored(page)).toContain('"hidden":["mobile"]');
  await expect.poll(() => stored(page)).toContain('"name":');

  await page.goto('/ui/patient-selector');
  await page.goto('/ui');
  await expect(grid.locator('tbody tr')).toHaveCount(20);
  await expect(grid.getByRole('columnheader', { name: 'Mobile' })).toHaveCount(0);
  await expect.poll(async () => (await name.boundingBox())!.width).toBeGreaterThan(before + 32);
});

test('three selected rows show the bulk bar with its actions and Clear; search stays', async ({
  page,
}) => {
  await page.goto('/ui');
  const demo = page.getByTestId('grid-demo');
  const grid = page.getByRole('table', { name: 'Example grid' });
  const rows = grid.locator('tbody tr');
  await expect(demo.getByTestId('grid-range')).toHaveText('1-20 of 45');

  await demo.getByLabel('Search', { exact: true }).fill('Test Patient 1');
  await expect(rows).toHaveCount(10);
  await expect(demo.getByTestId('grid-range')).toHaveText('1-10 of 10');
  await rows.first().focus();
  for (let i = 0; i < 3; i++) {
    if (i) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
  }

  const bar = demo.getByTestId('grid-bulk-bar');
  await expect(bar).toContainText('3 selected');
  await expect(demo.getByRole('search')).toBeHidden();
  // Selected rows are tinted with a 2 px accent on the left (drawn on the pinned first cell); an
  // unselected row is not.
  for (const index of [0, 1, 2]) {
    await expect(rows.nth(index)).toHaveAttribute('aria-selected', 'true');
    await expect(rows.nth(index).locator('td').first()).toHaveCSS(
      'box-shadow',
      / 2px 0px 0px 0px inset/,
    );
  }
  await expect(rows.nth(3).locator('td').first()).toHaveCSS('box-shadow', 'none');
  // The focused selected row keeps the selection tint.
  expect(await rows.nth(2).evaluate((row) => getComputedStyle(row).backgroundColor)).toBe(
    await rows.nth(0).evaluate((row) => getComputedStyle(row).backgroundColor),
  );
  expect(await rows.nth(0).evaluate((row) => getComputedStyle(row).backgroundColor)).not.toBe(
    await rows.nth(3).evaluate((row) => getComputedStyle(row).backgroundColor),
  );
  await bar.getByRole('button', { name: 'Print slips' }).click();
  await expect(demo.getByTestId('grid-demo-note')).toHaveText('Print slips for 3');

  await bar.getByRole('button', { name: 'Clear' }).click();
  await expect(bar).toBeHidden();
  await expect(demo.getByLabel('Search', { exact: true })).toHaveValue('Test Patient 1');
  await expect(rows).toHaveCount(10);
});

test('with two grids on a page, / focuses the search of the grid in use, else the first', async ({
  page,
}) => {
  await page.goto('/ui');
  const first = page.getByTestId('table-demo').getByLabel('Search', { exact: true });
  const second = page.getByTestId('grid-demo').getByLabel('Search', { exact: true });
  await expect(page.getByRole('table', { name: 'Example grid' }).locator('tbody tr')).toHaveCount(
    20,
  );
  await page.keyboard.press('/');
  await expect(first).toBeFocused();

  await page.getByRole('table', { name: 'Example grid' }).locator('tbody tr').first().focus();
  await page.keyboard.press('/');
  await expect(second).toBeFocused();
  await expect(second).toHaveValue('');

  // Used last, even after focus has left both grids.
  await page.getByRole('heading').first().click();
  await page.keyboard.press('/');
  await expect(second).toBeFocused();
});

test('a row checkbox toggles with the pointer in both grids', async ({ page }) => {
  await page.goto('/ui');
  for (const name of ['Example patients', 'Example grid']) {
    const row = page.getByRole('table', { name }).locator('tbody tr').first();
    await expect(row).toBeVisible();
    const box = row.getByRole('checkbox');
    await box.click();
    await expect(box).toBeChecked();
    await expect(row).toHaveAttribute('aria-selected', 'true');
    await box.click();
    await expect(box).not.toBeChecked();
  }
});

test('at 390 px grid cells stay on one line; a cut-short cell shows its full text', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/ui');
  const grid = page.getByRole('table', { name: 'Example grid' });
  await expect(grid.locator('tbody tr')).toHaveCount(20);
  const cell = grid.locator('tbody tr').first().locator('td', { hasText: 'Test Patient 01' });
  expect(await cell.evaluate((td) => getComputedStyle(td).whiteSpace)).toBe('nowrap');
  const uhid = grid.locator('tbody tr').first().locator('td', { hasText: 'U-0001' });
  // One line box for the identifier: it does not break over two lines.
  const lines = await uhid.evaluate((td) => {
    const range = document.createRange();
    range.selectNodeContents(td.querySelector('[data-cell-text]') ?? td);
    return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
  });
  expect(lines).toBe(1);

  // Amounts: two decimals, Indian grouping.
  await expect(grid.locator('tbody tr').nth(1).locator('td').nth(-2)).toHaveText('125.50');
  await cell.hover();
  await expect(cell).not.toHaveAttribute('title');
  const handle = page.getByTestId('grid-demo').locator('[data-testid="resize-name"]');
  await handle.focus();
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowLeft');
  await page.mouse.move(0, 0);
  await cell.hover();
  await expect(cell).toHaveAttribute('title', 'Test Patient 01');
});

for (const width of [1440, 1280, 768, 390]) {
  test(`grid with the bulk bar and range footer, baseline at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/ui');
    const demo = page.getByTestId('grid-demo');
    const rows = page.getByRole('table', { name: 'Example grid' }).locator('tbody tr');
    await expect(rows).toHaveCount(20);
    await readyForBaseline(page);
    await rows.first().focus();
    for (let i = 0; i < 3; i++) {
      if (i) await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Space');
    }
    await expect(demo.getByTestId('grid-bulk-bar')).toContainText('3 selected');
    await demo.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await expect(demo).toHaveScreenshot(`grid-bulk-${width}.png`, shot(page));
  });
}

test('the identity and actions columns stay pinned while the grid scrolls sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/ui');
  const grid = page.getByRole('table', { name: 'Example grid' });
  await expect(grid.locator('tbody tr')).toHaveCount(20);
  const first = grid.locator('tbody tr').first();
  const identity = first.locator('td').nth(1);
  const actions = first.getByTestId('row-actions');
  const before = { identity: await identity.boundingBox(), actions: await actions.boundingBox() };
  await grid.locator('xpath=..').evaluate((box) => (box.scrollLeft = box.scrollWidth));
  await expect(first.locator('td').nth(3)).not.toBeInViewport({ ratio: 1 });
  expect((await identity.boundingBox())?.x).toBe(before.identity?.x);
  expect((await actions.boundingBox())?.x).toBe(before.actions?.x);
});

test('row actions show on hover and focus; the icon runs the most common action', async ({
  page,
}) => {
  await page.goto('/ui');
  const demo = page.getByTestId('grid-demo');
  const rows = page.getByRole('table', { name: 'Example grid' }).locator('tbody tr');
  await expect(rows).toHaveCount(20);
  const actions = rows.nth(1).getByTestId('row-actions').locator('span').first();
  await page.mouse.move(0, 0);
  await expect(actions).toHaveCSS('opacity', '0');
  await rows.nth(1).hover();
  await expect(actions).toHaveCSS('opacity', '1');
  await page.mouse.move(0, 0);
  await rows.nth(1).focus();
  await expect(actions).toHaveCSS('opacity', '1');
  const print = rows.nth(1).getByTestId('row-primary-PRINT');
  await expect(print).toHaveAccessibleName(/^Print slip for /);
  await print.click();
  await expect(demo.getByTestId('grid-demo-note')).toHaveText(/^Print slip U-/);
  await rows
    .nth(1)
    .getByRole('button', { name: /^Actions for / })
    .click();
  await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Print slip' })).toHaveCount(0);
});

test('clicking a grid row opens the record once; its checkbox does not', async ({ page }) => {
  await page.goto('/ui');
  const note = page.getByTestId('grid-demo').getByTestId('grid-demo-note');
  const row = page.getByRole('table', { name: 'Example grid' }).locator('tbody tr').nth(2);
  await row.getByRole('checkbox').click();
  await expect(row).toHaveAttribute('aria-selected', 'true');
  await expect(note).toHaveText('');
  const opened: string[] = [];
  await page.exposeFunction('recordOpen', (text: string) => opened.push(text));
  await note.evaluate((el) =>
    new MutationObserver(() =>
      (globalThis as unknown as { recordOpen(t: string): void }).recordOpen(el.textContent ?? ''),
    ).observe(el, { childList: true, characterData: true, subtree: true }),
  );
  await row.locator('td', { hasText: 'Test Patient 03' }).click();
  await expect(note).toHaveText('Opened U-0003');
  // A double click on another row opens that record, once.
  await page
    .getByRole('table', { name: 'Example grid' })
    .locator('tbody tr')
    .nth(4)
    .locator('td', { hasText: 'Test Patient 05' })
    .dblclick();
  await expect(note).toHaveText('Opened U-0005');
  expect(opened).toEqual(['Opened U-0003', 'Opened U-0005']);
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 900 } });

  test('row actions are always shown, without hover or focus', async ({ page }) => {
    await page.goto('/ui');
    const rows = page.getByRole('table', { name: 'Example grid' }).locator('tbody tr');
    await expect(rows).toHaveCount(20);
    expect(await page.evaluate(() => matchMedia('(hover: none)').matches)).toBe(true);
    const actions = rows.nth(3).getByTestId('row-actions').locator('span').first();
    await expect(actions).toHaveCSS('opacity', '1');
  });
});
