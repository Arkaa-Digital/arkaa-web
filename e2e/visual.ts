import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/**
 * Screenshot options of the screen baselines. Font anti-aliasing differs slightly between hosts;
 * at phone width wrapped text makes that 3-4% of the picture on text-dense forms (Security and
 * sign-in measured 4.0% between hosts), so the phone limit is 5%.
 */
export function shot(page: Page) {
  const phone = (page.viewportSize()?.width ?? 1440) <= 640;
  return { animations: 'disabled', maxDiffPixelRatio: phone ? 0.05 : 0.02 } as const;
}

/**
 * Prepares a page for a visual baseline: fonts loaded and scrollbars hidden, because hosts draw
 * classic or overlay scrollbars and that alone changes a phone-width screenshot.
 */
export async function readyForBaseline(page: Page) {
  await page.addStyleTag({
    content: 'html { scrollbar-width: none; } ::-webkit-scrollbar { display: none; }',
  });
  await page.evaluate(() => document.fonts.ready);
}

/** Frontend standard: zero serious or critical accessibility violations on the screen as shown. */
export async function expectAccessible(page: Page) {
  const result = await new AxeBuilder({ page }).analyze();
  const blocking = result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(blocking).toEqual([]);
}
