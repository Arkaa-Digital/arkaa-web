import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DEPLOY = 'Arkaa-Digital/arkaa-deploy/.github/workflows/';
const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
const dockerfile = readFileSync('Dockerfile', 'utf8');
const nginx = readFileSync('docker/nginx.conf', 'utf8');

/** Splits the `jobs:` section into job name -> indented block text. */
function jobs(text: string): Map<string, string> {
  const section = text.slice(text.indexOf('\njobs:\n') + 7);
  const result = new Map<string, string>();
  let name = '';
  for (const line of section.split('\n')) {
    const header = /^ {2}([a-z][\w-]*):\s*$/.exec(line);
    if (header) {
      name = header[1];
      result.set(name, '');
    } else if (name) {
      result.set(name, `${result.get(name)}${line}\n`);
    }
  }
  return result;
}

describe('CI workflow', () => {
  const all = jobs(workflow);

  it('runs on pull requests, pushes to main and release tags', () => {
    expect(workflow).toMatch(
      /on:\n {2}pull_request:\n {2}push:\n {4}branches: \[main\]\n {4}tags: \['v\*'\]/,
    );
  });

  it('grants nothing at workflow level', () => {
    expect(workflow).toMatch(/^permissions: \{\}$/m);
  });

  it('calls only the shared workflows, pinned by commit SHA', () => {
    expect([...all.keys()]).toEqual(['build', 'image-check', 'image', 'scan', 'release']);
    for (const [name, block] of all) {
      expect(block, name).toMatch(new RegExp(`uses: ${DEPLOY}[a-z-]+\\.yml@[0-9a-f]{40}\\n`));
      expect(block, name).not.toMatch(/\n\s+(steps|run):/);
    }
  });

  it('pins every shared workflow to the same arkaa-deploy commit', () => {
    const pins = new Set(
      workflow.match(/(?<=arkaa-deploy\/\.github\/workflows\/[a-z-]+\.yml@)[0-9a-f]{40}/g),
    );
    expect(pins.size).toBe(1);
  });

  it('builds with pnpm and the extra checks', () => {
    const build = all.get('build') ?? '';
    expect(build).toContain(`${DEPLOY}angular-build.yml@`);
    expect(build).toMatch(/package-manager: pnpm\n/);
    expect(build).toMatch(/extra-scripts: lint format:check audit e2e\n/);
  });

  it('declares least-privilege permissions on every job', () => {
    const expected: Record<string, string[]> = {
      build: ['contents: read'],
      'image-check': ['contents: read'],
      image: ['contents: read', 'packages: write'],
      scan: ['contents: read', 'packages: read'],
      release: ['contents: write'],
    };
    for (const [name, block] of all) {
      const granted = /permissions:\n((?: {6}[a-z-]+: (?:read|write)\n)+)/.exec(block);
      expect(granted, name).not.toBeNull();
      expect(granted?.[1].trim().split(/\n\s*/), name).toEqual(expected[name]);
    }
    expect(workflow.match(/packages: write/g)).toHaveLength(1);
  });

  it('builds and scans the image on pull requests without publishing it', () => {
    const check = all.get('image-check') ?? '';
    expect(check).toContain(`${DEPLOY}image-check.yml@`);
    expect(check).toMatch(/needs: build\n\s+if: github.event_name == 'pull_request'\n/);
    expect(check).not.toContain('packages:');
  });

  it('publishes only on push, scans the digest and releases only tags', () => {
    expect(all.get('image')).toMatch(/needs: build\n\s+if: github.event_name == 'push'\n/);
    expect(all.get('scan')).toMatch(/needs: image\n/);
    expect(all.get('scan')).toContain('image: ${{ needs.image.outputs.image }}');
    expect(all.get('release')).toMatch(/needs: scan\n\s+if: github.ref_type == 'tag'\n/);
  });
});

describe('production image', () => {
  it('builds the shell with the locked pnpm version', () => {
    expect(dockerfile).toMatch(/^FROM node:24[\w.-]* AS build$/m);
    expect(dockerfile).toContain('corepack enable pnpm');
    expect(dockerfile).toContain('pnpm install --frozen-lockfile');
    expect(dockerfile).toContain('pnpm exec ng build shell');
  });

  it('serves static files as a non-root user on port 8080', () => {
    const runtime = dockerfile.slice(dockerfile.lastIndexOf('\nFROM '));
    expect(runtime).toMatch(/^\nFROM alpine:[\w.-]+\n/);
    expect(runtime).toContain('RUN apk upgrade --no-cache && apk add --no-cache nginx\n');
    expect(runtime).toContain('COPY --from=build /src/dist/shell/browser /usr/share/nginx/html');
    expect(runtime.match(/^USER .*$/gm)).toEqual(['USER nginx']);
    expect(runtime.indexOf('RUN nginx -t')).toBeGreaterThan(runtime.indexOf('USER nginx'));
    expect(runtime).toMatch(/^EXPOSE 8080$/m);
    expect(nginx).toMatch(/listen 8080;/);
    expect(nginx).not.toMatch(/^\s*user /m);
    expect(nginx).toContain('pid /tmp/nginx.pid;');
  });

  it('falls back to index.html and never caches the entry files', () => {
    expect(nginx).toContain('try_files $uri $uri/ /index.html;');
    expect(nginx).toMatch(
      /location ~ \^\/\(index\\\.html\|importmap\\\.json\|remoteEntry\\\.json\)\$ \{[^}]*no-store/,
    );
    expect(nginx).toContain('add_header X-Content-Type-Options nosniff always;');
    expect(nginx).toContain('server_tokens off;');
  });
});
