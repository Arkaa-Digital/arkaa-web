import { existsSync, readFileSync } from 'node:fs';
import { matchesGlob } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import config, { COVERAGE_BASELINE } from '../vitest.config';

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };
const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
const angular = JSON.parse(readFileSync('angular.json', 'utf8')) as {
  projects: Record<
    string,
    { architect: { esbuild: { configurations: Record<string, { budgets?: unknown }> } } }
  >;
};

async function lint(text: string, filePath: string): Promise<string[]> {
  const [result] = await new ESLint().lintText(text, { filePath });
  return result.messages.filter((message) => message.severity === 2).map((m) => m.ruleId ?? '');
}

describe('quality gates', () => {
  it('runs lint, format check, tests with coverage and the audit in CI', () => {
    expect(workflow).toMatch(/extra-scripts: lint format:check audit e2e\n/);
    expect(pkg.scripts['lint']).toBe('eslint .');
    expect(pkg.scripts['format:check']).toBe('prettier --check .');
    expect(pkg.scripts['audit']).toBe('pnpm audit --audit-level high');
  });

  it('fails the unit test run below 80% statement coverage (standards/00 quality gate)', () => {
    const coverage = config.test?.coverage;
    expect(coverage?.enabled).toBe(true);
    expect(coverage && 'thresholds' in coverage ? coverage.thresholds : undefined).toEqual({
      statements: 80,
    });
  });

  it('measures application and library sources, with exceptions recorded by path', () => {
    const coverage = config.test?.coverage;
    const include = (coverage && 'include' in coverage ? coverage.include : undefined) ?? [];
    const exclude = (coverage && 'exclude' in coverage ? coverage.exclude : undefined) ?? [];
    const measured = (file: string) =>
      include.some((glob) => matchesGlob(file, glob)) &&
      !exclude.some((glob) => matchesGlob(file, glob));

    expect(measured('apps/shell/patient-search.ts')).toBe(true);
    expect(measured('apps/template-remote/record-list.ts')).toBe(true);
    expect(measured('libs/ui/new-widget.ts')).toBe(true);
    expect(measured('apps/shell/menu.spec.ts')).toBe(false);
    expect(measured('apps/shell/main.ts')).toBe(false);
    for (const file of COVERAGE_BASELINE) {
      expect(existsSync(file), file).toBe(true);
    }
  });

  it('reports template accessibility problems as errors', async () => {
    expect(await lint('<img src="photo.png">\n', 'libs/ui/fixture.html')).toContain(
      '@angular-eslint/template/alt-text',
    );
    expect(await lint('<div (click)="open()">Open</div>\n', 'libs/ui/fixture.html')).toEqual(
      expect.arrayContaining(['@angular-eslint/template/click-events-have-key-events']),
    );
    expect(
      await lint('<img src="photo.png" alt="Patient photo">\n', 'libs/ui/fixture.html'),
    ).toEqual([]);
  });

  it('checks inline component templates too', async () => {
    const component = [
      "import { Component } from '@angular/core';",
      '',
      "@Component({ selector: 'arkaa-fixture', template: '<img src=\"photo.png\">' })",
      'export class Fixture {}',
      '',
    ].join('\n');
    expect(await lint(component, 'libs/ui/fixture.ts')).toContain(
      '@angular-eslint/template/alt-text',
    );
  });
  it('fails the production build above the frontend standard budgets (§6.1)', () => {
    for (const project of ['shell', 'template-remote']) {
      const production = angular.projects[project]?.architect.esbuild.configurations['production'];
      expect(production?.budgets, project).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: 'initial', maximumError: '300kB' }),
          expect.objectContaining({ type: 'anyScript', maximumError: '150kB' }),
          expect.objectContaining({ type: 'anyComponentStyle', maximumError: '6kB' }),
        ]),
      );
    }
  });
});
