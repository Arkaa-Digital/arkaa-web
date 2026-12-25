import { expect, test } from '@playwright/test';
import { openAdmin } from './admin-nav';
import { mockKeycloak } from './keycloak-mock';
import { expectAccessible, readyForBaseline, shot } from './visual';

test('adds a Global Indicator value and rejects a duplicate code', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await openAdmin(page, 'Masters');
  await expect(page.getByRole('heading', { name: 'Masters', level: 1 })).toBeVisible();

  await page.getByRole('button', { name: /^Title/ }).click();
  const values = page.getByRole('list', { name: 'Title values' });
  await expect(values.getByRole('listitem')).toHaveCount(3);

  await page.getByRole('button', { name: 'Add value' }).click();
  const drawer = page.getByRole('dialog', { name: 'Add value' });
  await drawer.getByRole('textbox', { name: 'Code', exact: true }).fill('dr');
  await drawer.getByRole('textbox', { name: 'Display text', exact: true }).fill('Dr');
  await drawer.getByRole('button', { name: 'Add value' }).click();
  await expect(page.getByRole('status').filter({ hasText: '"Dr" added' })).toBeVisible();
  await expect(values.getByRole('listitem').filter({ hasText: 'Dr' })).toBeVisible();
  await expect(drawer).toBeHidden();

  await page.getByRole('button', { name: 'Add value' }).click();
  await drawer.getByRole('textbox', { name: 'Code', exact: true }).fill('MR');
  await drawer.getByRole('textbox', { name: 'Display text', exact: true }).fill('Mister');
  await drawer.getByRole('button', { name: 'Add value' }).click();
  await expect(drawer.getByRole('alert')).toHaveText('This code is already used in this indicator');
});

test('adds a value at a chosen position and rejects an out-of-range one', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/masters');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page.getByRole('button', { name: /^Title/ }).click();
  const values = page.getByRole('list', { name: 'Title values' });

  await page.getByRole('button', { name: 'Add value' }).click();
  const drawer = page.getByRole('dialog', { name: 'Add value' });
  await drawer.getByRole('textbox', { name: 'Code', exact: true }).fill('PROF');
  await drawer.getByRole('textbox', { name: 'Display text', exact: true }).fill('Prof');
  await drawer.getByLabel('Position').fill('1');
  await drawer.getByRole('button', { name: 'Add value' }).click();
  await expect(values.getByRole('listitem').first()).toContainText('Prof');
  await expect(drawer).toBeHidden();

  await page.getByRole('button', { name: 'Add value' }).click();
  await drawer.getByRole('textbox', { name: 'Code', exact: true }).fill('REV');
  await drawer.getByRole('textbox', { name: 'Display text', exact: true }).fill('Rev');
  await drawer.getByLabel('Position').fill('99');
  await drawer.getByRole('button', { name: 'Add value' }).click();
  await expect(drawer.getByRole('alert')).toHaveText(
    'Enter a sort order from 1 to one more than the number of values',
  );
});

test('edits a value inline, moves it with the menu and by dragging', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/masters');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page.getByRole('button', { name: /^Title/ }).click();
  const values = page.getByRole('list', { name: 'Title values' });
  const first = await values.getByRole('listitem').first().innerText();

  const second = values.getByRole('listitem').nth(1);
  const name = (await second.innerText()).split('\n')[0]!.trim();
  await second.getByRole('button', { name: `Actions for ${name}` }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const input = second.getByRole('textbox', { name: `Display text for ${name}` });
  await input.fill(`${name} (edited)`);
  await second.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Value saved' })).toBeVisible();
  await expect(second).toContainText(`${name} (edited)`);

  await second.getByRole('button', { name: `Actions for ${name} (edited)` }).click();
  await page.getByRole('menuitem', { name: 'Move up' }).click();
  await expect(values.getByRole('listitem').first()).toContainText(`${name} (edited)`);
  await expect(page.getByRole('status').filter({ hasText: 'is now first' })).toBeVisible();

  const handle = values.getByRole('listitem').nth(1).locator('[cdkdraghandle]');
  const target = values.getByRole('listitem').first();
  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  await page.mouse.move(from!.x + 5, from!.y + 5);
  await page.mouse.down();
  await page.mouse.move(from!.x + 5, from!.y - 10, { steps: 5 });
  await page.mouse.move(to!.x + 10, to!.y + 5, { steps: 10 });
  await page.mouse.up();
  await expect(values.getByRole('listitem').first()).toContainText(first.split('\n')[0]!);
});

test('system values cannot be deactivated', async ({ page }) => {
  await mockKeycloak(page, 'tenant-admin');
  await page.goto('/admin/masters');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await page.getByRole('button', { name: /^Gender/ }).click();
  const values = page.getByRole('list', { name: 'Gender values' });
  const male = values.getByRole('listitem').filter({ hasText: 'Male' }).first();
  await expect(male).toContainText('system');
  await male.getByRole('button', { name: /^Actions for Male/ }).click();
  await expect(page.getByRole('menuitem', { name: 'Deactivate' })).toBeDisabled();
});

test('Global Indicators are not reachable without the masters permission', async ({ page }) => {
  await mockKeycloak(page, 'doctor');
  await page.goto('/admin/masters');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('heading', { name: 'Not available yet' })).toBeVisible();
});

for (const [width, height] of [
  [1440, 900],
  [768, 900],
  [390, 844],
] as const) {
  test(`masters visual baseline at ${width} px (DOC-007 06)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockKeycloak(page, 'tenant-admin');
    await page.goto('/admin/masters');
    await page.getByRole('button', { name: 'Main Hospital' }).click();
    await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`masters-${width}.png`, shot(page));
    await expectAccessible(page);
    // Edit state: inline input with Cancel and Save, then the Add value drawer.
    const first = page
      .getByRole('list', { name: /values$/ })
      .getByRole('listitem')
      .first();
    await first.getByRole('button', { name: /^Actions for / }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await expect(first.getByRole('button', { name: 'Save' })).toBeVisible();
    await expectAccessible(page);
    await first.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Add value' }).click();
    await expect(page.getByRole('dialog', { name: 'Add value' })).toBeVisible();
    await expectAccessible(page);
  });
}
