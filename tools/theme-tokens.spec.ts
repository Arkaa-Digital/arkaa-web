import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const tokens = readFileSync('libs/ui/tokens.css', 'utf8');

function block(selector: string): Record<string, string> {
  const start = tokens.indexOf(`${selector} {`);
  const body = tokens.slice(start, tokens.indexOf('}', start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
    out[m[1] as string] = (m[2] as string).trim().toLowerCase();
  }
  return out;
}

function luminance(hex: string): number {
  const v = hex.replace('#', '');
  const ch = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
  const lin = ch.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (lin[0] as number) + 0.7152 * (lin[1] as number) + 0.0722 * (lin[2] as number);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const light = block('@theme static');
const dark = block('.arkaa-dark');
const highContrast = block('.arkaa-high-contrast');

// [foreground, background] token pairs that carry body or control text.
const textPairs: [string, string][] = [
  ['color-primary-contrast', 'color-primary'],
  ['color-primary-contrast', 'color-primary-dark'],
  ['color-text', 'color-background'],
  ['color-text', 'color-surface-muted'],
  ['color-text', 'color-row-hover'],
  ['color-text-muted', 'color-surface'],
  ['color-text-muted', 'color-surface-muted'],
  ['color-text-subtle', 'color-surface'],
  ['color-accent-text', 'color-accent-soft'],
  ['color-brand', 'color-surface'],
  ['color-brand', 'color-beige'],
  ['color-status-waiting-text', 'color-status-waiting'],
  ['color-status-doctor-text', 'color-status-doctor'],
  ['color-status-billing-text', 'color-status-billing'],
  ['color-status-done-text', 'color-status-done'],
  ['color-flag-clinical-text', 'color-flag-clinical'],
];

describe('WEB-024 approved theme tokens', () => {
  it('uses the approved white and orange palette', () => {
    expect(light).toMatchObject({
      'color-primary': '#bc5b00',
      'color-primary-dark': '#a64f00',
      'color-primary-contrast': '#ffffff',
      'color-accent': '#f28c1c',
      'color-accent-soft': '#ffe9d2',
      'color-accent-text': '#8a4100',
      'color-brand': '#6b2e2e',
      'color-background': '#ffffff',
      'color-surface': '#ffffff',
      'color-surface-muted': '#faf6f0',
      'color-beige': '#f7f2ea',
      'color-border': '#ece5dc',
      'color-border-strong': '#dcd2c5',
      'color-text': '#2a2320',
      'color-text-muted': '#6e625b',
      'color-text-subtle': '#7a6e66',
      'color-row-hover': '#fff4e8',
      'color-status-waiting': '#fff1e0',
      'color-status-waiting-text': '#8a4100',
      'color-status-doctor': '#e8f0fb',
      'color-status-doctor-text': '#1f4e8c',
      'color-status-billing': '#f3ecfa',
      'color-status-billing-text': '#5b2b8c',
      'color-status-done': '#eaf5ec',
      'color-status-done-text': '#2e6b3a',
      'color-flag-clinical': '#fdecec',
      'color-flag-clinical-text': '#9b1c1c',
    });
  });

  it('uses the v2 type scale (WEB-032: page 18, section 14, body and dense 13, label and caption 12)', () => {
    expect(light['text-page']).toBe('18px');
    expect(light['text-section']).toBe('14px');
    expect(light['text-body']).toBe(
      'calc(13px + var(--arkaa-density-text-step) + var(--arkaa-text-step))',
    );
    expect(light['text-dense']).toBe(light['text-body']);
    expect(light['text-label']).toBe('12px');
    expect(light['text-caption']).toBe('12px');
    expect([light['radius-control'], light['radius-card'], light['radius-dialog']]).toEqual([
      '6px',
      '8px',
      '10px',
    ]);
  });

  it('switches only sizes between compact and comfortable density (standard 04 §1)', () => {
    const compact = block('.arkaa-compact');
    const comfortable = block('.arkaa-comfortable');
    expect(compact).toMatchObject({
      'size-topbar': '48px',
      'size-nav': '224px',
      'size-nav-item': '32px',
      'arkaa-density-text-step': '0px',
    });
    expect(comfortable).toMatchObject({
      'size-topbar': '56px',
      'size-nav': '240px',
      'size-nav-item': '40px',
      'arkaa-density-text-step': '1px',
    });
    expect(Object.keys(comfortable).every((key) => key in compact)).toBe(true);
    expect(block('.arkaa-text-small')['arkaa-text-step']).toBe('-1px');
    expect(block('.arkaa-text-large')['arkaa-text-step']).toBe('1px');
  });

  it('reduces every motion duration to 0 ms except opacity (70 ms)', () => {
    const reduced = block('.arkaa-reduced-motion');
    expect(Object.values(reduced)).toEqual(['0ms', '0ms', '0ms', '0ms']);
    expect(tokens).toContain('--motion-opacity: 70ms;');
    expect(tokens.match(/@media \(prefers-reduced-motion: reduce\)/g)).toHaveLength(1);
  });

  for (const [name, scheme] of [
    ['light', light],
    ['dark', { ...light, ...dark }],
    ['high contrast', { ...light, ...highContrast }],
  ] as const) {
    it(`meets WCAG 2.2 AA (4.5:1) for text in the ${name} theme`, () => {
      for (const [fg, bg] of textPairs) {
        const ratio = contrast(scheme[fg] as string, scheme[bg] as string);
        expect(ratio, `${fg} on ${bg}`).toBeGreaterThanOrEqual(name === 'high contrast' ? 7 : 4.5);
      }
    });
  }

  it('keeps colours in tokens only (no hard-coded hex colours in apps or libs)', () => {
    const offenders: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) walk(path);
        else if (
          /\.(ts|css|html)$/.test(entry) &&
          !/\.spec\.ts$/.test(entry) &&
          !path.endsWith('tokens.css')
        ) {
          const text = readFileSync(path, 'utf8');
          // Colour literals only (template reference variables such as #fac are not colours).
          if (/:\s*#[0-9a-fA-F]{3,8}\b|['"`]#[0-9a-fA-F]{3,8}['"`]/.test(text))
            offenders.push(path);
        }
      }
    };
    walk('apps');
    walk('libs');
    expect(offenders).toEqual([]);
  });
});
