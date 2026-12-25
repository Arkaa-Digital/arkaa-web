// WEB-032: the /kit gallery ships in the demo build and never in production. A production build
// may still emit the gallery chunk on disk, but nothing may load it; the demo build must load it.
// Usage: node tools/check-kit-build.mjs [<dist dir> <present|absent>]...
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const MARKER = 'arkaa-kit-foundations';

function files(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(js|mjs|html|json)$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
}

/** Whether the build loads the gallery: some other file names the chunk that holds it. */
export function loadsKit(dir) {
  const all = files(dir).map((file) => ({ file, text: readFileSync(file, 'utf8') }));
  const kit = all.filter(({ text }) => text.includes(MARKER)).map(({ file }) => basename(file));
  return kit.some((name) =>
    all.some(({ file, text }) => basename(file) !== name && text.includes(name)),
  );
}

const args = process.argv.slice(2);
const checks = args.length
  ? Array.from({ length: args.length / 2 }, (_, i) => [args[2 * i], args[2 * i + 1]])
  : [
      ['dist/shell/browser', 'absent'],
      ['dist/shell-demo/browser', 'present'],
    ];
let failed = false;
for (const [dir, expected] of checks) {
  const loaded = loadsKit(dir);
  const ok = expected === 'present' ? loaded : !loaded;
  console.log(
    `${ok ? 'ok' : 'FAIL'}: ${dir} ${loaded ? 'loads' : 'does not load'} the /kit gallery (expected ${expected})`,
  );
  failed ||= !ok;
}
process.exit(failed ? 1 : 0);
