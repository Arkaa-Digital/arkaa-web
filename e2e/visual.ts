import type { Page } from '@playwright/test';

/**
 * Screenshot options of the screen baselines. Font anti-aliasing differs slightly between hosts;
 * at phone width wrapped text makes that about 3% of the picture, so the phone limit is 4%.
 */
export function shot(page: Page) {
  const phone = (page.viewportSize()?.width ?? 1440) <= 640;
  return { animations: 'disabled', maxDiffPixelRatio: phone ? 0.04 : 0.02 } as const;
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
