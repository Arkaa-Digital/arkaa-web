import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();
const RULE = 'arkaa/no-template-call-with-arguments';

/** Lints a component with `template` inline and returns the rule ids of the errors. */
async function errors(template: string): Promise<string[]> {
  const text = [
    "import { ChangeDetectionStrategy, Component } from '@angular/core';",
    '@Component({',
    "  selector: 'arkaa-x',",
    '  changeDetection: ChangeDetectionStrategy.OnPush,',
    `  template: \`${template}\`,`,
    '})',
    'export class X {}',
    '',
  ].join('\n');
  const [result] = await eslint.lintText(text, { filePath: 'libs/ui/x.ts' });
  return (result?.messages ?? []).filter((m) => m.severity === 2).map((m) => m.ruleId ?? '');
}

describe('frontend standard §3.2: no method calls in templates', () => {
  it.each([
    '{{ label(row) }}',
    '<input [value]="field.get(profile)" />',
    '@if (canSet(bed, 1)) { <p>x</p> }',
    '{{ items().join(", ") }}',
    '@for (row of rows(); track key()(row)) { <p>x</p> }',
    '{{ user?.name?.slice(0, 2) }}',
  ])('fails the lint for %s', async (template) => {
    expect(await errors(template)).toContain(RULE);
  });

  it.each([
    '{{ message() }}',
    '@for (row of rows(); track row.id) { <p>{{ row.label }}</p> }',
    '<button type="button" (click)="edit(row)">Edit</button>',
    '<input (input)="set($any($event.target).value)" />',
    '{{ value | date: "short" }}',
  ])('allows %s', async (template) => {
    expect(await errors(template)).not.toContain(RULE);
  });
});
