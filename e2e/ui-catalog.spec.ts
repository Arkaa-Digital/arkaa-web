import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('the component catalog has no serious or critical accessibility violations', async ({
  page,
}) => {
  await page.goto('/ui');
  await expect(
    page.getByRole('table', { name: 'Example patients' }).locator('tbody tr'),
  ).toHaveCount(20);
  const result = await new AxeBuilder({ page }).include('arkaa-ui-catalog').analyze();
  const serious = result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(serious).toEqual([]);
});

for (const width of [1440, 768]) {
  test(`catalog visual baseline at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/ui');
    await expect(
      page.getByRole('table', { name: 'Example patients' }).locator('tbody tr'),
    ).toHaveCount(20);
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`ui-catalog-${width}.png`, {
      fullPage: true,
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
    });
  });
}
