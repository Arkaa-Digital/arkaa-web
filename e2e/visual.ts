import type { Page } from '@playwright/test';

/** Screenshot options of the screen baselines: font anti-aliasing differs slightly between hosts. */
export const SHOT = { animations: 'disabled', maxDiffPixelRatio: 0.02 } as const;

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
