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

const METHOD_RULE = 'arkaa-ts/no-template-method-call';

/** Lints a component whose class body is given, and returns the rule ids of the errors. */
async function classErrors(template: string, body: string): Promise<string[]> {
  const text = [
    "import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';",
    '@Component({',
    "  selector: 'arkaa-x',",
    '  changeDetection: ChangeDetectionStrategy.OnPush,',
    `  template: \`${template}\`,`,
    '})',
    `export class X {${body}}`,
    '',
  ].join('\n');
  const [result] = await eslint.lintText(text, { filePath: 'libs/ui/x.ts' });
  return (result?.messages ?? []).filter((m) => m.severity === 2).map((m) => m.ruleId ?? '');
}

describe('frontend standard §3.2: zero-argument method calls versus signal reads', () => {
  it.each([
    ['{{ total() }}', ' protected total() { return 1; } '],
    ['@if (canEdit()) { <p>x</p> }', ' protected canEdit() { return true; } '],
    ['<p [title]="label()">x</p>', ' protected label() { return "x"; } '],
  ])('fails the lint for the method call %s', async (template, body) => {
    expect(await classErrors(template, body)).toContain(METHOD_RULE);
  });

  it.each([
    ['{{ count() }}', ' protected readonly count = signal(0); '],
    [
      '{{ double() }}',
      ' private readonly n = signal(1); protected readonly double = computed(() => this.n() * 2); ',
    ],
    ['<button type="button" (click)="save()">Save</button>', ' protected save() { return; } '],
    [
      '{{ subtotal() }}',
      ' protected readonly subtotal = signal(0); protected total() { return 1; } ',
    ],
  ])('allows the signal read or event handler %s', async (template, body) => {
    expect(await classErrors(template, body)).not.toContain(METHOD_RULE);
  });
});

/** Lints a component that names an external template next to `tools/eslint/fixtures/x.ts`. */
async function externalErrors(templateUrl: string, body: string): Promise<string[]> {
  const text = [
    "import { ChangeDetectionStrategy, Component, signal } from '@angular/core';",
    '@Component({',
    "  selector: 'arkaa-x',",
    '  changeDetection: ChangeDetectionStrategy.OnPush,',
    `  templateUrl: '${templateUrl}',`,
    '})',
    `export class X {${body}}`,
    '',
  ].join('\n');
  const [result] = await eslint.lintText(text, { filePath: 'tools/eslint/fixtures/x.ts' });
  return (result?.messages ?? []).filter((m) => m.severity === 2).map((m) => m.ruleId ?? '');
}

describe('frontend standard §3.2: method calls in external templates', () => {
  it('fails the lint for a zero-argument method call in a templateUrl file', async () => {
    expect(
      await externalErrors('./method-call.html', ' protected total() { return 1; } '),
    ).toContain(METHOD_RULE);
  });

  it('allows signal reads and event handlers in a templateUrl file', async () => {
    expect(
      await externalErrors(
        './signal-read.html',
        ' protected readonly count = signal(0); protected save() { return; } ',
      ),
    ).not.toContain(METHOD_RULE);
  });
});
