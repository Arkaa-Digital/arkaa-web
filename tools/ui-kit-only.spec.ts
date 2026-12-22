import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Owner rule (WEB-026): screens use libs/ui only, so no raw <table> and no <button> without the
 * arkaaButton directive. Screens built before the rule are listed here and move off the list when
 * WEB-027/WEB-028 rebuild them on the approved designs; the list may only shrink.
 */
export const RAW_MARKUP_BASELINE = [
  'apps/shell/src/app/core/auth/sign-in.page.ts',
  'apps/shell/src/app/core/layout/layout.ts',
  'apps/shell/src/app/features/admin/feature-number-series/number-series.page.ts',
  'apps/shell/src/app/features/admin/feature-roles/roles.page.ts',
  'apps/shell/src/app/features/admin/feature-settings/settings.page.ts',
  'apps/shell/src/app/features/admin/feature-users/users.page.ts',
  'apps/shell/src/app/features/masters/feature-global-indicators/global-indicators.page.ts',
  'apps/shell/src/app/features/organisation/feature-departments/departments.page.ts',
  'apps/shell/src/app/features/organisation/feature-organisation/organisation.page.ts',
  'apps/shell/src/app/features/organisation/feature-wards/ward-setup.page.ts',
  'apps/shell/src/app/features/workflow/feature-library/pipeline.page.ts',
  'apps/shell/src/app/features/workflow/feature-library/workflows.page.ts',
  'apps/shell/src/app/features/workflow/feature-my-tasks/my-tasks.page.ts',
  'apps/shell/src/app/features/workflow/feature-run-monitor/run-monitor.page.ts',
];

/** Raw markup a screen must take from libs/ui instead. */
export function rawMarkup(source: string): string[] {
  const found: string[] = [];
  if (/<table\b/.test(source)) found.push('raw <table>: use arkaa-data-table');
  for (const tag of source.match(/<button\b[^>]*>/g) ?? []) {
    if (!/\barkaaButton\b/.test(tag))
      found.push(`unstyled ${tag.split(/\s/)[0]}>: add arkaaButton`);
  }
  if (/from ['"]primeng/.test(source)) found.push('PrimeNG import: use libs/ui');
  return found;
}

function screenFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return screenFiles(path);
    return /\.(ts|html)$/.test(entry.name) && !entry.name.endsWith('.spec.ts') ? [path] : [];
  });
}

describe('screens use the libs/ui kit only', () => {
  it('flags raw tables, unstyled buttons and PrimeNG imports', () => {
    expect(rawMarkup('<table><tr><td>1</td></tr></table>')).toEqual([
      'raw <table>: use arkaa-data-table',
    ]);
    expect(rawMarkup('<button type="button" (click)="x()">Save</button>')).toEqual([
      'unstyled <button>: add arkaaButton',
    ]);
    expect(rawMarkup(`import { ButtonModule } from 'primeng/button';`)).toEqual([
      'PrimeNG import: use libs/ui',
    ]);
  });

  it('accepts kit buttons and the data table', () => {
    expect(
      rawMarkup('<button arkaaButton variant="secondary" type="button">Cancel</button>'),
    ).toEqual([]);
    expect(rawMarkup('<arkaa-data-table [source]="users" />')).toEqual([]);
  });

  it('keeps new and rebuilt screens free of raw markup', () => {
    const offenders = screenFiles('apps')
      .filter((file) => !RAW_MARKUP_BASELINE.includes(file))
      .map((file) => ({ file, found: rawMarkup(readFileSync(file, 'utf8')) }))
      .filter(({ found }) => found.length);
    expect(offenders).toEqual([]);
  });

  it('removes a screen from the baseline once it is clean', () => {
    const clean = RAW_MARKUP_BASELINE.filter(
      (file) => rawMarkup(readFileSync(file, 'utf8')).length === 0,
    );
    expect(clean).toEqual([]);
  });
});
