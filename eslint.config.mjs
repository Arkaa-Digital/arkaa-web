import { readdirSync } from 'node:fs';
import angular from 'angular-eslint';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import importX from 'eslint-plugin-import-x';
import tseslint from 'typescript-eslint';
import templateCalls from './tools/eslint/template-calls.mjs';
import templateMethodCalls from './tools/eslint/template-method-calls.mjs';

/** Libraries other code may reach only through their public `index.ts` (frontend standard §2.1). */
const LIBS = ['core', 'ui'];
const TARGETS = ['./apps', ...LIBS.map((lib) => `./libs/${lib}`)];
const throughIndex = TARGETS.flatMap((target) =>
  LIBS.filter((lib) => target !== `./libs/${lib}`).map((lib) => ({
    target,
    from: `./libs/${lib}`,
    // The UI catalog is a lazy route entry of the shell, so it stays out of the eager index.
    except:
      target === './apps' && lib === 'ui' ? ['./index.ts', './ui-catalog.ts'] : ['./index.ts'],
    message: `Import @arkaa/${lib} (its index.ts), not its internals.`,
  })),
);

/**
 * Shell feature domains (apps/shell/src/app/features/<domain>, frontend standard §2.1): a domain
 * reaches another domain only through its published data-access index (no deep imports), a
 * data-access folder never imports another domain, and a feature-* folder never imports a sibling
 * feature-* folder. Folders are read from disk so a new domain is covered.
 */
const FEATURES = './apps/shell/src/app/features';
const dirs = (path) =>
  readdirSync(path, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
const DOMAINS = dirs(FEATURES);
const featureZones = DOMAINS.flatMap((domain) => [
  // Cross-domain needs go through the other domain's published data-access facade (its index.ts).
  ...DOMAINS.filter((other) => other !== domain).map((other) => ({
    target: `${FEATURES}/${domain}`,
    from: `${FEATURES}/${other}`,
    except: ['./data-access/index.ts'],
    message:
      'A feature domain imports another domain only through its data-access index; else use routing or core.',
  })),
  // A data-access folder never imports another domain, not even its facade.
  {
    target: `${FEATURES}/${domain}/data-access`,
    from: DOMAINS.filter((other) => other !== domain).map((other) => `${FEATURES}/${other}`),
    message: 'A data-access folder never imports another domain.',
  },
  ...dirs(`${FEATURES}/${domain}`)
    .filter((name) => name.startsWith('feature-'))
    .map((feature, _, features) => ({
      target: `${FEATURES}/${domain}/${feature}`,
      from: features
        .filter((other) => other !== feature)
        .map((other) => `${FEATURES}/${domain}/${other}`),
      message:
        'A feature never imports a sibling feature; move shared code to data-access or util.',
    })),
]).filter((zone) => !Array.isArray(zone.from) || zone.from.length > 0);

/**
 * Dependency rules of frontend standard §2.1 and ADR-027 for the current folders:
 * libs/core = core, libs/ui = shared/ui; screens live in the feature domains of each app
 * (apps/shell/src/app/features, apps/template-remote/src/app/features). The shell and a plug-in
 * remote never import each other: the shell loads a remote only at runtime (ADR-027).
 */
const zones = [
  { target: './libs', from: './apps', message: 'Libraries never import from an app.' },
  {
    target: './libs/ui',
    from: './libs/core',
    message: 'The shared design system imports only shared code.',
  },
  {
    target: './apps/template-remote',
    from: './apps/shell',
    message: 'A plug-in remote never imports the shell; use @arkaa/core and @arkaa/ui.',
  },
  {
    target: './apps/shell',
    from: './apps/template-remote',
    message: 'The shell loads a plug-in remote only at runtime, never by import.',
  },
  ...throughIndex,
  ...featureZones,
];

export default tseslint.config(
  { ignores: ['.angular/', 'coverage/', 'dist/', 'playwright-report/', 'test-results/'] },
  {
    files: ['**/*.ts'],
    extends: [...tseslint.configs.recommended, ...angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    rules: {
      // Frontend standard §1: every component uses OnPush change detection.
      '@angular-eslint/prefer-on-push-component-change-detection': 'error',
    },
  },
  {
    files: ['**/*.ts'],
    plugins: { 'import-x': importX },
    settings: {
      // Without these the plugin skips .ts files when it follows imports, so no-cycle sees nothing.
      'import-x/extensions': ['.ts'],
      'import-x/parsers': { '@typescript-eslint/parser': ['.ts'] },
      'import-x/resolver-next': [createTypeScriptImportResolver({ project: './tsconfig.json' })],
    },
    rules: {
      'import-x/no-restricted-paths': ['error', { zones }],
      'import-x/no-cycle': ['error', { ignoreExternal: true }],
    },
  },
  {
    files: ['**/*.ts'],
    plugins: { 'arkaa-ts': templateMethodCalls },
    rules: {
      // Frontend standard §3.2: zero-argument calls to component methods are not signal reads.
      'arkaa-ts/no-template-method-call': 'error',
    },
  },
  {
    files: ['**/*.html'],
    extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
    plugins: { arkaa: templateCalls },
    rules: {
      // Frontend standard §3.2 and §15: no method calls in templates except signal reads.
      'arkaa/no-template-call-with-arguments': 'error',
    },
  },
);
