import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/** WEB-032: one class on <html> per choice; the kit page shows the tokens as they render. */
async function openKit(page: Page, classes: string[]) {
  await page.goto('/kit/foundations');
  await expect(page.getByRole('heading', { name: 'Foundations' })).toBeVisible();
  await page.evaluate((names) => {
    const root = document.documentElement;
    root.classList.remove('arkaa-compact', 'arkaa-comfortable', 'arkaa-text-large', 'arkaa-dark');
    root.classList.add(...names);
  }, classes);
  await page.evaluate(() => document.fonts.ready);
}

const px = (page: Page, selector: string, property: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), property);

test('compact density gives 13 px body text, comfortable and Large give 15 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openKit(page, ['arkaa-compact']);
  expect(await px(page, '.text-body', 'font-size')).toBe('13px');
  expect(await px(page, 'html', '--size-topbar')).toBe('48px');
  expect(await px(page, 'html', '--size-nav-item')).toBe('32px');
  await openKit(page, ['arkaa-comfortable', 'arkaa-text-large']);
  expect(await px(page, '.text-body', 'font-size')).toBe('15px');
  expect(await px(page, 'html', '--size-topbar')).toBe('56px');
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('every motion token is 0 ms except opacity (70 ms)', async ({ page }) => {
    await openKit(page, ['arkaa-compact']);
    for (const token of ['--motion-instant', '--motion-fast', '--motion-base', '--motion-panel']) {
      expect(await px(page, 'html', token)).toBe('0ms');
    }
    expect(await px(page, 'html', '--motion-opacity')).toBe('70ms');
  });
});

test('the kit foundations page has no serious or critical accessibility violations', async ({
  page,
}) => {
  await openKit(page, ['arkaa-compact']);
  const result = await new AxeBuilder({ page }).include('arkaa-kit-foundations').analyze();
  const serious = result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(serious).toEqual([]);
});

for (const width of [1440, 1280, 768, 390]) {
  for (const density of ['compact', 'comfortable']) {
    for (const theme of ['light', 'dark']) {
      test(`kit visual baseline at ${width} px, ${density}, ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        const classes = [`arkaa-${density}`, ...(theme === 'dark' ? ['arkaa-dark'] : [])];
        await openKit(page, classes);
        await expect(page).toHaveScreenshot(`kit-${width}-${density}-${theme}.png`, {
          fullPage: true,
          animations: 'disabled',
          maxDiffPixelRatio: 0.02,
        });
      });
    }
  }
}
