import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();

/** Rule ids of the errors ESLint reports for `text` placed at `filePath`. */
async function errors(filePath: string, text: string): Promise<string[]> {
  const [result] = await eslint.lintText(text, { filePath });
  return (result?.messages ?? []).filter((m) => m.severity === 2).map((m) => m.ruleId ?? '');
}

const RESTRICTED = 'import-x/no-restricted-paths';

describe('frontend standard §2.1: dependency rules fail the lint', () => {
  it('a feature screen imports libraries only through their public index', async () => {
    const screen = 'apps/shell/src/app/features/admin/feature-settings/x.ts';
    const libs = '../../../../../../../libs';
    expect(
      await errors(screen, `export { SettingsApi } from '${libs}/core/settings';\n`),
    ).toContain(RESTRICTED);
    expect(await errors(screen, `export { Drawer } from '${libs}/ui/form/drawer';\n`)).toContain(
      RESTRICTED,
    );
    expect(await errors(screen, "export { SettingsApi } from '@arkaa/core';\n")).not.toContain(
      RESTRICTED,
    );
  });

  it('the shared design system never imports core, screens or apps', async () => {
    expect(await errors('libs/ui/x.ts', "export { ShellSession } from '@arkaa/core';\n")).toContain(
      RESTRICTED,
    );
    expect(
      await errors(
        'libs/ui/x.ts',
        "export * from '../../apps/template-remote/src/app/features/template';\n",
      ),
    ).toContain(RESTRICTED);
  });

  it('libraries never import from an app, so a plug-in never imports a shell screen', async () => {
    expect(
      await errors(
        'libs/core/x.ts',
        "export * from '../../apps/shell/src/app/core/layout/menu';\n",
      ),
    ).toContain(RESTRICTED);
  });

  it('keeps the shell and a plug-in remote apart, so the remote loads only at runtime', async () => {
    expect(
      await errors(
        'apps/template-remote/src/app/features/template/x.ts',
        "export * from '../../../../../shell/src/app/features/workflow';\n",
      ),
    ).toContain(RESTRICTED);
    expect(
      await errors(
        'apps/shell/src/app/core/layout/x.ts',
        "export * from '../../../../../template-remote/src/app/features/template';\n",
      ),
    ).toContain(RESTRICTED);
    expect(
      await errors(
        'apps/template-remote/src/app/features/template/x.ts',
        "export * from '@arkaa/ui';\n",
      ),
    ).not.toContain(RESTRICTED);
  });

  it('fails the lint for an import cycle between real files', async () => {
    // The cycle check follows imports on disk, so the fixture is written, linted and removed.
    const dir = mkdtempSync(join('libs', 'cycle-fixture-'));
    try {
      writeFileSync(join(dir, 'a.ts'), "import { b } from './b';\nexport const a = () => b;\n");
      writeFileSync(join(dir, 'b.ts'), "import { a } from './a';\nexport const b = () => a;\n");
      const results = await eslint.lintFiles([join(dir, 'a.ts')]);
      const rules = results.flatMap((r) =>
        r.messages.filter((m) => m.severity === 2).map((m) => m.ruleId),
      );
      expect(rules).toContain('import-x/no-cycle');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
