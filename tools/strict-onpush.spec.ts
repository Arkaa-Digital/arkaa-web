import { readFileSync } from 'node:fs';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const tsconfig = JSON.parse(readFileSync('tsconfig.json', 'utf8')) as {
  compilerOptions: Record<string, unknown>;
  angularCompilerOptions: Record<string, unknown>;
};

async function errors(text: string): Promise<string[]> {
  const [result] = await new ESLint().lintText(text, { filePath: 'libs/ui/sample.ts' });
  return (result?.messages ?? []).filter((m) => m.severity === 2).map((m) => m.ruleId ?? '');
}

describe('frontend standard §1: strict TypeScript and OnPush', () => {
  it('turns on the strict compiler flags of the standard', () => {
    expect(tsconfig.compilerOptions).toMatchObject({
      strict: true,
      noImplicitOverride: true,
      noPropertyAccessFromIndexSignature: true,
      noUncheckedIndexedAccess: true,
      exactOptionalPropertyTypes: true,
    });
    expect(tsconfig.angularCompilerOptions['strictTemplates']).toBe(true);
  });

  it('fails lint for a component without OnPush change detection', async () => {
    const component = `import { Component } from '@angular/core';
@Component({ selector: 'arkaa-sample', template: '' })
export class Sample {}
`;
    expect(await errors(component)).toContain(
      '@angular-eslint/prefer-on-push-component-change-detection',
    );
  });

  it('accepts a component with OnPush change detection', async () => {
    const component = `import { ChangeDetectionStrategy, Component } from '@angular/core';
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-sample',
  template: '',
})
export class Sample {}
`;
    expect(await errors(component)).not.toContain(
      '@angular-eslint/prefer-on-push-component-change-detection',
    );
  });
});
