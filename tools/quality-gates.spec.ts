import { readFileSync } from 'node:fs';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import config from '../vitest.config';

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };
const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');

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

  it('fails the unit test run below 70% statement coverage', () => {
    const coverage = config.test?.coverage;
    expect(coverage?.enabled).toBe(true);
    expect(coverage && 'thresholds' in coverage ? coverage.thresholds : undefined).toEqual({
      statements: 70,
    });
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
});
