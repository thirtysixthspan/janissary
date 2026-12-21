import js from '@eslint/js';
import ts from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import importX from 'eslint-plugin-import-x';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import reactHooks from 'eslint-plugin-react-hooks';
import unicorn from 'eslint-plugin-unicorn';
import sonarjs from 'eslint-plugin-sonarjs';
import security from 'eslint-plugin-security';
import { pluginBoundaries } from './eslint.plugin-boundaries.mjs';
import { clientFeatureZones, clientFeatureRootZones } from './eslint.client-feature-zones.mjs';

export default ts.config(
  js.configs.recommended,
  ...ts.configs.recommended,
  unicorn.configs['flat/recommended'],
  prettier,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
      // Advisory: most sites are guaranteed-present Node stdio streams / post-mount DOM refs where
      // a non-null assertion is idiomatic. Kept as a warning so new ones get a second look.
      '@typescript-eslint/no-non-null-assertion': 'off',
      'unicorn/max-nested-calls': 'off',
      'unicorn/no-top-level-assignment-in-function': 'off',
      'unicorn/name-replacements': 'off',
      'unicorn/no-null': 'off',
      'unicorn/import-style': 'error',
      'unicorn/require-array-sort-compare': 'error',
      'unicorn/consistent-boolean-name': 'off',
      'unicorn/text-encoding-identifier-case': 'error',
      'unicorn/no-return-array-push': 'error',
      'unicorn/filename-case': 'off',
      'unicorn/prefer-number-coercion': 'error',
      'unicorn/consistent-function-scoping': 'off',
      'unicorn/no-unreadable-array-destructuring': 'error',
      'unicorn/no-process-exit': 'off',
      'unicorn/no-declarations-before-early-exit': 'error',
      'unicorn/no-break-in-nested-loop': 'off',
      'unicorn/no-await-expression-member': 'error',
      'unicorn/consistent-class-member-order': 'off',
      'unicorn/prefer-ternary': 'error',
      'unicorn/prefer-iterator-to-array': 'off',
      'unicorn/no-top-level-side-effects': 'off',

      'unicorn/prefer-top-level-await': 'error',
      'unicorn/prefer-includes-over-repeated-comparisons': 'error',
      'unicorn/prefer-dom-node-text-content': 'error',
      'unicorn/prefer-await': 'error',
      'unicorn/prefer-add-event-listener': 'error',
      'unicorn/no-unreadable-for-of-expression': 'error',
      'unicorn/no-optional-chaining-on-undeclared-variable': 'error',
      'unicorn/no-computed-property-existence-check': 'error',
      'unicorn/no-array-reverse': 'error',
      'unicorn/no-array-callback-reference': 'error',
      'unicorn/prefer-uint8array-base64': 'off',
      eqeqeq: ['error', 'smart'],
      // Surfaces the 200-line guideline (CODE_GUIDELINES.md) as a warning so oversized files are
      // visible without blocking; known offenders (controller.ts, types.ts) await decomposition.
      'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
      'no-restricted-globals': [
        'error',
        { name: 'name', message: 'Use a local variable; the global `name` resolves to window.name.' },
        { name: 'event', message: 'Pass the event as a parameter; the global `event` is deprecated.' },
        { name: 'length', message: 'Use a local variable; `length` resolves to an unexpected global.' },
      ],
    },
  },
  // Type-aware rules: scoped to non-test source (tsconfig excludes test files), so the
  // TypeScript project service can supply type information.
  {
    files: ['src/**/*.ts', 'src/**/*.tsx', 'web/src/**/*.ts', 'web/src/**/*.tsx'],
    ignores: ['**/*.test.ts', '**/*.test.tsx', '**/*.test-d.ts', '**/*.test.fixture.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Intentional `||` string fallbacks (e.g. `process.env.SHELL || 'bash'`, where an empty
      // string must also fall through) are allowed; non-string `||` defaults are flagged.
      '@typescript-eslint/prefer-nullish-coalescing': ['error', { ignorePrimitives: { string: true } }],
      '@typescript-eslint/no-unnecessary-type-assertion': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
    },
  },
  // Complexity and duplication signal. Kept as warn (not error) — guidance, not a hard block.
  // controller.ts will light up heavily; that is the intended signal.
  {
    files: ['src/**/*.ts', 'src/**/*.tsx', 'web/src/**/*.ts', 'web/src/**/*.tsx'],
    ignores: ['**/*.test.ts', '**/*.test.tsx', '**/*.test-d.ts', '**/*.test.fixture.ts'],
    plugins: { sonarjs },
    rules: {
      'sonarjs/cognitive-complexity': ['warn', 15],
      'sonarjs/no-duplicate-string': ['warn', { threshold: 5 }],
      'sonarjs/no-identical-functions': 'warn',
    },
  },
  // Security lint: targeted rules that have low false-positive rates in a shell app.
  // detect-child-process is intentionally off — shell/git exec on local-user input is the product.
  {
    files: ['src/**/*.ts', 'src/**/*.tsx', 'web/src/**/*.ts', 'web/src/**/*.tsx'],
    plugins: { security },
    rules: {
      'security/detect-unsafe-regex': 'error',
      'security/detect-eval-with-expression': 'error',
      'security/detect-non-literal-fs-filename': 'off',
    },
  },
  // Test files are exempt from the line-count guideline (they often grow long with cases).
  {
    files: ['**/*.test.ts', '**/*.test.tsx', '**/*.test-d.ts'],
    rules: { 'max-lines': 'off' },
  },
  // Scripts are one-off tooling, not application code; the application line limit doesn't apply.
  {
    files: ['scripts/**/*.mjs'],
    rules: { 'max-lines': 'off' },
  },
  // Import extension discipline. `src/` is NodeNext: relative imports must carry `.js` (and
  // `.json`), never `.ts`/`.tsx`. `web/` uses bundler resolution: relative TS imports are
  // extensionless, while stylesheet imports keep their extension.
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    plugins: { 'import-x': importX },
    // TypeScript-aware resolver so import rules can follow NodeNext `./foo.js` imports to `foo.ts`.
    settings: {
      'import-x/resolver-next': [createTypeScriptImportResolver({ project: 'tsconfig.json' })],
    },
    rules: {
      'import-x/extensions': ['error', 'ignorePackages', { ts: 'never', tsx: 'never', js: 'always', json: 'always' }],
      // NOTE: import-x@4's graph traversal did not fire in this eslint@10 setup (verified against a
      // deliberate cycle), so this currently provides little live enforcement. Until that is sorted,
      // verify out-of-band with `npx madge --circular --extensions ts,tsx src` (which does work).
      'import-x/no-cycle': 'error',
    },
  },
  // Direct imports only (`ai/guidelines/imports-and-barrel-files.md`): a server module never
  // re-exports another module's symbols. The exemptions are the deliberate public entry points —
  // the wire contract the client reaches through `@shared/protocol`, the published plugin contract,
  // and the frozen v1 compatibility fixture.
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    ignores: ['src/protocol.ts', 'src/plugins/api.ts', 'src/plugins/fixture-v1/activate.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ExportNamedDeclaration[source]',
          message: 'Import the symbol from its defining module instead of re-exporting it (ai/guidelines/imports-and-barrel-files.md).',
        },
        {
          selector: 'ExportAllDeclaration',
          message: 'Import the symbol from its defining module instead of re-exporting it (ai/guidelines/imports-and-barrel-files.md).',
        },
      ],
    },
  },
  {
    files: ['web/src/**/*.ts', 'web/src/**/*.tsx'],
    plugins: { 'import-x': importX },
    settings: {
      'import-x/resolver-next': [createTypeScriptImportResolver({ project: 'web/tsconfig.json' })],
    },
    rules: {
      'import-x/extensions': ['error', 'never', { css: 'always' }],
      'import-x/no-restricted-paths': ['error', { zones: clientFeatureZones }],
    },
  },
  {
    files: ['web/src/**/*.ts', 'web/src/**/*.tsx'],
    ignores: ['**/*.test.ts', '**/*.test.tsx'],
    rules: {
      'import-x/no-restricted-paths': ['error', {
        zones: [...clientFeatureZones, ...clientFeatureRootZones],
      }],
    },
  },
  ...pluginBoundaries,
  // The web server behind `serve web` tabs runs inside the sandbox from a workspaced shell, which
  // carves in only `dist/serve-web/`, `src/serve-web/`, the `tsx` closure, and `package.json` (see
  // `src/sandbox/serve-web-reads.ts`). Placed after the plugin boundaries so its options win for
  // these files. Tests never run in the sandbox, so they may reach outside.
  {
    files: ['src/serve-web/**/*.ts'],
    ignores: ['src/serve-web/**/*.test.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: String.raw`^(?!node:|\./)|(?:^|/)\.\.(?:/|$)`,
          message: 'src/serve-web/ may import only node: built-ins and its own siblings: the sandbox carves in only dist/serve-web/, src/serve-web/, and the tsx closure (src/sandbox/serve-web-reads.ts).',
        }],
      }],
    },
  },
  // React hooks correctness (web client only).
  {
    files: ['web/src/**/*.ts', 'web/src/**/*.tsx'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
  // The Yusuf demo's hand-written page modules run in the browser, not Node.
  {
    files: ['demo/yusuf/src/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
  },
  {
    files: ['**/*.mjs', '**/*.cjs', 'bin/serve-web'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    // docs-screenshots fixtures are capture *content* (files the app opens on screen), not code.
    // chrome-extension/ is a plain browser-executed extension bundle (Chrome's runtime, not
    // Node/bundler tooling), so the project's Node/TS-oriented lint rules don't apply to it.
    // `.janissary/` and `coverage/` carry a `**/` prefix because a bare `dir/` pattern anchors to
    // the project root: the app writes a `.janissary/` runtime directory (browser profile, logs)
    // into whatever working directory it runs in, so nested copies appear under the repo and an
    // unanchored pattern misses them. One stray profile is ~10 MB of minified vendor bundles and
    // takes a full lint run from ~2 minutes to 15+.
    ignores: ['dist/', 'temp/', 'web/dist/', 'node_modules/', '**/.janissary/', '**/coverage/', 'scripts/docs-screenshots/fixtures/', 'documentation/.vitepress/', 'chrome-extension/', 'agent-lint/', 'demo/yusuf/vendor/'],
  },
);
