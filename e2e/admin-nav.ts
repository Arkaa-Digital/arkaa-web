import type { Page } from '@playwright/test';

/** Opens an administration page the way a user does: gear, group, then the page link. */
export async function openAdmin(page: Page, group: string, pageLink?: string) {
  await page.getByRole('button', { name: 'Administration' }).click();
  await page.locator('#arkaa-admin-panel').getByRole('link', { name: group }).click();
  if (pageLink) {
    await page
      .getByRole('navigation', { name: `${group} pages` })
      .getByRole('link', { name: pageLink, exact: true })
      .click();
  }
}

/** Switches facility from the top-bar switcher. */
export async function switchFacility(page: Page, current: string, next: string) {
  await page.getByRole('banner').getByRole('button', { name: current }).click();
  await page.getByRole('menuitemcheckbox', { name: next }).click();
}
