import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

/** Every source file that ends up in a browser bundle or page. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : sourceFiles(path);
    return /\.(ts|html|css)$/.test(name) && !name.endsWith('.spec.ts') ? [path] : [];
  });
}

const FILES = [...sourceFiles('apps'), ...sourceFiles('libs')];

/** A stylesheet, font, icon or script loaded from another origin. */
const REMOTE_ASSET = [
  /<link[^>]+href=["']https?:\/\//i,
  /<script[^>]+src=["']https?:\/\//i,
  /<img[^>]+src=["']https?:\/\//i,
  /@import\s+(url\()?["']?https?:\/\//i,
  /url\(\s*["']?https?:\/\//i,
  /@font-face[^}]*src:[^}]*https?:\/\//is,
];

const pkg = JSON.parse(read('package.json')) as { dependencies?: Record<string, string> };

describe('frontend standard: fonts and icons self-hosted', () => {
  it('finds the page, style and component sources', () => {
    expect(FILES).toContain('apps/shell/index.html');
    expect(FILES).toContain('apps/shell/styles.css');
    expect(FILES).toContain('libs/ui/tokens.css');
  });

  it.each(FILES)('%s loads no stylesheet, font, icon or script from another origin', (path) => {
    const source = read(path);
    for (const pattern of REMOTE_ASSET) expect(source).not.toMatch(pattern);
  });

  it('bundles the Inter font from an installed package', () => {
    expect(pkg.dependencies).toHaveProperty('@fontsource-variable/inter');
    expect(read('apps/shell/styles.css')).toMatch(/^@import '@fontsource-variable\/inter';/m);
    expect(read('libs/ui/tokens.css')).toMatch(/--font-sans:\s*'Inter Variable'/);
  });

  it('rejects a remote font or icon link', () => {
    const remote = [
      '<link rel="stylesheet" href="https://fonts.example.org/css?family=Inter" />',
      "@import url('https://icons.example.org/icons.css');",
      "@font-face { font-family: X; src: url('https://cdn.example.org/x.woff2'); }",
    ];
    for (const sample of remote) {
      expect(REMOTE_ASSET.some((pattern) => pattern.test(sample))).toBe(true);
    }
    expect(
      REMOTE_ASSET.some((pattern) => pattern.test("@import '@fontsource-variable/inter';")),
    ).toBe(false);
  });
});
