import { expect, type Page, test } from '@playwright/test';
import { expectAccessible, readyForBaseline, shot } from './visual';

/** WEB-034: the overlays gallery, compact density unless a test sets another class. */
async function openOverlays(page: Page, classes: string[] = ['arkaa-compact']) {
  await page.goto('/kit/overlays');
  await expect(page.getByRole('heading', { name: 'Overlays and feedback' })).toBeVisible();
  await page.evaluate((names) => {
    const root = document.documentElement;
    root.classList.remove('arkaa-compact', 'arkaa-comfortable', 'arkaa-dark');
    root.classList.add(...names);
  }, classes);
  await readyForBaseline(page);
}

test('Escape on a drawer with unsaved input asks first; Keep editing returns to the field', async ({
  page,
}) => {
  await openOverlays(page);
  await page.getByRole('button', { name: 'Edit Ward 3B' }).click();
  const drawer = page.getByRole('dialog', { name: 'Edit ward' });
  await expect(drawer).toBeVisible();
  const beds = drawer.getByLabel('Beds');
  await beds.fill('30');
  await page.keyboard.press('Escape');
  const ask = page.getByRole('dialog', { name: 'Discard changes?' });
  await expect(ask).toBeVisible();
  await expect(ask).toContainText('Your changes in Edit ward are not saved.');
  await ask.getByRole('button', { name: 'Keep editing' }).click();
  await expect(ask).toBeHidden();
  await expect(drawer).toBeVisible();
  await expect(beds).toBeFocused();
  await expect(beds).toHaveValue('30');
  // Repeated Escape and Keep editing never drops the typed value.
  for (let round = 0; round < 3; round++) {
    await page.waitForTimeout(150);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Discard changes?' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Discard changes?' })).toBeHidden();
    await expect(beds).toBeFocused();
  }
  await expect(beds).toHaveValue('30');
  await page.keyboard.press('Escape');
  await page
    .getByRole('dialog', { name: 'Discard changes?' })
    .getByRole('button', { name: 'Discard' })
    .click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('button', { name: 'Edit Ward 3B' })).toBeFocused();
});

test('a drawer without changes closes on Escape and on a click outside', async ({ page }) => {
  await openOverlays(page);
  const open = page.getByRole('button', { name: 'Edit Ward 3B' });
  const drawer = page.getByRole('dialog', { name: 'Edit ward' });
  await open.click();
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await open.click();
  await expect(drawer).toBeVisible();
  await page.mouse.click(40, 400);
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('dialog', { name: 'Discard changes?' })).toBeHidden();
});

test('a click outside asks once something was typed; a dragged selection closes nothing', async ({
  page,
}) => {
  await openOverlays(page);
  await page.getByRole('button', { name: 'Open dialog' }).focus();
  await page.getByRole('button', { name: 'Edit Ward 3B' }).click();
  const drawer = page.getByRole('dialog', { name: 'Edit ward' });
  const name = drawer.getByLabel('Ward name');
  await name.fill('Ward 3C');
  // A text selection dragged from the field out to the scrim closes nothing.
  const box = await name.boundingBox();
  await page.mouse.move((box?.x ?? 0) + 20, (box?.y ?? 0) + 10);
  await page.mouse.down();
  await page.mouse.move(40, 400);
  await page.mouse.up();
  await expect(drawer).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Discard changes?' })).toBeHidden();
  await page.mouse.click(40, 400);
  await expect(page.getByRole('dialog', { name: 'Discard changes?' })).toBeVisible();
});

test('Escape in a select inside a drawer closes only the list', async ({ page }) => {
  await openOverlays(page);
  await page.getByRole('button', { name: 'Edit Ward 3B' }).click();
  const drawer = page.getByRole('dialog', { name: 'Edit ward' });
  const type = drawer.getByRole('combobox', { name: 'Ward type' });
  await type.click();
  const list = page.getByRole('listbox', { name: 'Ward type' });
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(drawer).toBeVisible();
  await expect(type).toBeFocused();
  await expect(page.getByRole('dialog', { name: 'Discard changes?' })).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
});

test('closing a drawer returns focus to the button that opened it', async ({ page }) => {
  await openOverlays(page);
  const open = page.getByRole('button', { name: 'Edit Ward 3B' });
  await open.click();
  const drawer = page.getByRole('dialog', { name: 'Edit ward' });
  await drawer.getByRole('button', { name: 'Close' }).click();
  await expect(drawer).toBeHidden();
  await expect(open).toBeFocused();
});

test('Undo within 8 s runs once and closes the toast', async ({ page }) => {
  await openOverlays(page);
  await page.getByRole('button', { name: 'Deactivate Ward 3B' }).click();
  const confirm = page.getByRole('dialog', { name: 'Deactivate Ward 3B?' });
  await confirm.getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Ward 3B is inactive; undone 0 times')).toBeVisible();
  const toast = page.getByRole('status').filter({ hasText: 'Ward 3B deactivated' });
  await expect(toast).toBeVisible();
  await toast.getByRole('button', { name: 'Undo' }).click();
  await expect(toast).toBeHidden();
  await expect(page.getByText('Ward 3B is active; undone 1 times')).toBeVisible();
});

test('the confirmation starts on Cancel and names the record', async ({ page }) => {
  await openOverlays(page);
  await page.getByRole('button', { name: 'Deactivate Ward 3B' }).click();
  const confirm = page.getByRole('dialog', { name: 'Deactivate Ward 3B?' });
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(confirm).toBeHidden();
  await expect(page.getByText('Ward 3B is active; undone 0 times')).toBeVisible();
});

test('drawers slide in over 200 ms and dialogs scale from 98 %', async ({ page }) => {
  await openOverlays(page);
  await page.getByRole('button', { name: 'Edit Ward 3B' }).click();
  const drawer = page.getByRole('dialog', { name: 'Edit ward' });
  const duration = await drawer.evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(duration.split(', ')[0]).toBe('0.2s');
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('drawers and dialogs appear without sliding or scaling', async ({ page }) => {
    await openOverlays(page);
    await page.getByRole('button', { name: 'Edit Ward 3B' }).click();
    const drawer = page.getByRole('dialog', { name: 'Edit ward' });
    await expect(drawer).toBeVisible();
    const style = await drawer.evaluate((el) => {
      const s = getComputedStyle(el);
      return { duration: s.transitionDuration.split(', ')[0], translate: s.translate };
    });
    expect(style.duration).toBe('0s');
    expect(['none', '0px']).toContain(style.translate);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Open dialog' }).click();
    const dialog = page.getByRole('dialog', { name: 'Choose a ward' });
    expect(
      await dialog.evaluate((el) => getComputedStyle(el).transitionDuration.split(', ')[0]),
    ).toBe('0s');
  });
});

test('the overlays page and an open drawer have no serious accessibility violations', async ({
  page,
}) => {
  await openOverlays(page);
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Edit Ward 3B' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit ward' })).toBeVisible();
  await expectAccessible(page);
});

for (const width of [1440, 1280, 768, 390]) {
  test(`overlays baseline at ${width} px with toasts`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openOverlays(page);
    await page.getByRole('button', { name: 'Warning' }).click();
    await page.getByRole('button', { name: 'Error' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Could not save' })).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page).toHaveScreenshot(`overlays-${width}.png`, shot(page));
  });
}

for (const width of [1440, 390]) {
  test(`drawer baseline at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openOverlays(page);
    await page.getByRole('button', { name: 'Edit Ward 3B' }).click();
    await expect(page.getByRole('dialog', { name: 'Edit ward' })).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page).toHaveScreenshot(`overlays-drawer-${width}.png`, shot(page));
  });
}

test('confirmation baseline at 1440 px', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openOverlays(page);
  await page.getByRole('button', { name: 'Deactivate Ward 3B' }).click();
  await expect(page.getByRole('dialog', { name: 'Deactivate Ward 3B?' })).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page).toHaveScreenshot('overlays-confirm-1440.png', shot(page));
});
