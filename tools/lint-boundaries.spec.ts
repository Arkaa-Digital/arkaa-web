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
  it('a screen library imports other libraries only through their public index', async () => {
    expect(
      await errors('libs/admin/x.ts', "export { SettingsApi } from '../core/settings';\n"),
    ).toContain(RESTRICTED);
    expect(
      await errors('libs/admin/x.ts', "export { Drawer } from '../ui/form/drawer';\n"),
    ).toContain(RESTRICTED);
    expect(
      await errors('libs/admin/x.ts', "export { SettingsApi } from '@arkaa/core';\n"),
    ).not.toContain(RESTRICTED);
  });

  it('the shared design system never imports core, screens or apps', async () => {
    expect(await errors('libs/ui/x.ts', "export { ShellSession } from '@arkaa/core';\n")).toContain(
      RESTRICTED,
    );
    expect(await errors('libs/ui/x.ts', "export * from '../admin/settings';\n")).toContain(
      RESTRICTED,
    );
  });

  it('libraries never import from an app, and a plug-in never imports a screen library', async () => {
    expect(await errors('libs/core/x.ts', "export * from '../../apps/shell/menu';\n")).toContain(
      RESTRICTED,
    );
    expect(
      await errors('libs/remote-template/x.ts', "export * from '../admin/workflows';\n"),
    ).toContain(RESTRICTED);
  });

  it('turns on the import cycle check', async () => {
    const config = (await eslint.calculateConfigForFile('libs/core/index.ts')) as {
      rules: Record<string, unknown>;
    };
    expect(config.rules['import-x/no-cycle']).toEqual([2, expect.anything()]);
  });
});
