import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

const pkg = JSON.parse(read('package.json')) as {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};
const angular = JSON.parse(read('angular.json')) as {
  projects: Record<string, { architect: Record<string, { options?: { polyfills?: string[] } }> }>;
};

/** Every application entry point: the shell and the stand-alone plug-in host. */
const ENTRY_POINTS = ['apps/shell/bootstrap.ts', 'apps/template-remote/bootstrap.ts'];

describe('frontend standard §1: zoneless change detection', () => {
  it('does not install zone.js', () => {
    expect(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })).not.toContain('zone.js');
  });

  it('loads no zone.js polyfill in any build or test target', () => {
    const polyfills = Object.values(angular.projects).flatMap((project) =>
      Object.values(project.architect).flatMap((target) => target.options?.polyfills ?? []),
    );
    expect(polyfills.filter((p) => p.startsWith('zone.js'))).toEqual([]);
  });

  it.each(ENTRY_POINTS)('%s provides zoneless change detection explicitly', (path) => {
    const source = read(path);
    expect(source).toMatch(
      /import \{[^}]*\bprovideZonelessChangeDetection\b[^}]*\} from '@angular\/core'/,
    );
    expect(source).toMatch(/providers: \[\s*provideZonelessChangeDetection\(\),/);
  });
});
