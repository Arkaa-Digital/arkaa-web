import { expect, type Page, test } from '@playwright/test';
import { mockKeycloak } from './keycloak-mock';
import { expectAccessible, readyForBaseline, shot } from './visual';

const DEFINITION = {
  schemaVersion: 1,
  code: 'lab-import',
  steps: [{ kind: 'source' }, { kind: 'filter', when: 'value > 0' }],
};

/** Live pipelines (CORE-016) on mocked answers of the workflow service. */
async function livePipelines(page: Page) {
  await page.route('**/assets/config.json', async (route) => {
    const config = await (await route.fetch()).json();
    await route.fulfill({ json: { ...config, liveApis: ['pipelines'] } });
  });
  await page.route('**/api/workflow/v1/pipelines/lab-import/versions/1', (route) =>
    route.fulfill({ json: DEFINITION }),
  );
  await page.route('**/api/workflow/v1/pipelines/lab-import/versions/1:dry-run', (route) =>
    route.fulfill({ json: [{ value: 3 }] }),
  );
}

async function openPipeline(page: Page) {
  await mockKeycloak(page, 'tenant-admin');
  await livePipelines(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Main Hospital' }).click();
  await expect(page.getByRole('button', { name: 'Administration' })).toBeVisible();
  // The editor has no menu entry; it is opened by its address from the workflow library.
  await page.evaluate(() => {
    history.pushState(null, '', '/admin/workflows/pipelines');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByRole('heading', { name: 'Pipeline editor', level: 1 })).toBeVisible();
  await page.getByLabel('Pipeline code').fill('lab-import');
  await page.getByLabel('Version').fill('1');
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Definition' })).toHaveValue(/lab-import/);
  await page.getByRole('textbox', { name: 'Sample rows' }).fill('[{"value":3},{"value":0}]');
  await page.getByRole('button', { name: 'Test with sample data' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'nothing was written' })).toHaveText(
    'The test returned 1 row; nothing was written.',
  );
}

test('opens a pipeline version and tests it on sample rows without writing', async ({ page }) => {
  await openPipeline(page);
  await expect(page.getByLabel('Test output')).toContainText('"value": 3');
  await expect(page.getByRole('button', { name: 'Publish version 1' })).toBeEnabled();
});

for (const [width, height] of [
  [1440, 900],
  [768, 900],
  [390, 844],
] as const) {
  test(`pipeline editor visual baseline at ${width} px (DOC-007 08b)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openPipeline(page);
    await readyForBaseline(page);
    await expect(page).toHaveScreenshot(`pipeline-editor-${width}.png`, shot(page));
    await expectAccessible(page);
  });
}
