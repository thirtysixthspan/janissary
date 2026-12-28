import { beforeAll, describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import path from 'node:path';

// The eight restricted-import blocks in `eslint.plugin-boundaries.mjs` encode the whole plugin
// architecture — plugins may not reach past their API, host infrastructure may import only a
// manifest, core reaches behavior only through the lazy loader maps, and the client plugin host must
// not pull a shared contract into the entry bundle. They are intricate regexes with negative
// lookaheads and a type-only exemption, and a regex that stops matching disables its rule silently:
// the first symptom would be a plugin's chunk folded into the entry bundle, which nothing reports.
//
// Technique copied from `src/eslint-feature-boundaries.test.ts`. Sources are synthetic and linted
// against paths that need not exist, so the cases stay valid as plugins come and go.

const eslint = new ESLint({
  cwd: process.cwd(),
  overrideConfigFile: path.join(process.cwd(), 'eslint.config.mjs'),
});

// Matched by suffix rather than exact id: the config writes the bare rule name while
// `allowTypeImports` is a typescript-eslint option, so either rule may be the one that resolves.
async function boundaryMessages(source: string, filePath: string) {
  const [result] = await eslint.lintText(source, { filePath: path.join(process.cwd(), filePath) });
  return result.messages.filter((message) => message.ruleId?.endsWith('no-restricted-imports'));
}

const importOf = (specifier: string) => `import * as x from '${specifier}'; void x;`;
const typeImportOf = (specifier: string) => `import type * as X from '${specifier}'; export type Y = X;`;

describe('plugin architecture import boundaries', () => {
  // ESLint loads eslint.config.mjs lazily on the first lint, so the whole config would otherwise be
  // billed to whichever case runs first and blow the default timeout. Paid here rather than assumed
  // paid by the feature-boundary suite, since the two run separately.
  beforeAll(async () => {
    await boundaryMessages('export {};', 'src/plugins/video/activate.ts');
  });

  it.each([
    [
      'a server plugin reaching a host internal',
      importOf('../../tab/openers.js'), 'src/plugins/video/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'a server plugin reaching an API implementation module',
      importOf('../api/capabilities.js'), 'src/plugins/video/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'the server API importing plugin behavior',
      importOf('../video/activate.js'), 'src/plugins/api/index.ts',
      'through src/plugins/loaders.ts',
    ],
    [
      'a client plugin reaching the websocket client',
      importOf('../../ws'), 'web/src/plugins/video/index.tsx',
      'must use their client API',
    ],
    [
      'a client plugin reaching a non-plugin shared module',
      importOf('@shared/protocol'), 'web/src/plugins/video/index.tsx',
      'import-free shared contract',
    ],
    [
      'host infrastructure statically importing plugin behavior',
      importOf('./video/activate.js'), 'src/plugins/host.ts',
      'only a plugin manifest',
    ],
    [
      'a core server module importing plugin behavior',
      importOf('../plugins/video/activate.js'), 'src/tab/openers.ts',
      'through src/plugins/loaders.ts',
    ],
    [
      'a core web module importing a plugin entry',
      importOf('./plugins/video/index'), 'web/src/App.tsx',
      'through web/src/plugins/registry.tsx',
    ],
    [
      'the client plugin host importing a shared contract as a value',
      importOf('@shared/plugins/video/shared'), 'web/src/plugins/registry.tsx',
      'into the entry bundle',
    ],
    [
      'the client plugin host statically importing a plugin entry',
      importOf('./video/index'), 'web/src/plugins/registry.tsx',
      'only through the literal import()',
    ],
    [
      'an editor plugin reaching the editor model',
      importOf('../../model'), 'web/src/editor/plugins/multiselect/index.ts',
      "instead of the editor's internals",
    ],
    [
      'an overlay plugin reaching the command bar',
      importOf('../../shared/command-bar/CommandBarShell'), 'web/src/overlay-plugins/clipboard-history/index.tsx',
      'must use web/src/overlay-plugins/api.ts',
    ],
    [
      'an overlay plugin reaching the overlay registry',
      importOf('../../pickers/overlay-registry'), 'web/src/overlay-plugins/clipboard-history/store.ts',
      'must use web/src/overlay-plugins/api.ts',
    ],
  ])('rejects %s at the plugin boundary', async (_name, source, filePath, fragment) => {
    const messages = await boundaryMessages(source, filePath);
    expect(messages).toHaveLength(1);
    // Checked by message, not just by count: a case that tripped a different block's rule would
    // otherwise pass while its own block sat broken.
    expect(messages[0]?.message.toLowerCase()).toContain(fragment.toLowerCase());
  }, 15_000);

  it.each([
    ['a server plugin using its host API', importOf('../api/index.js'), 'src/plugins/video/activate.ts'],
    ['host infrastructure importing an API module', importOf('./api/capabilities.js'), 'src/plugins/host.ts'],
    ['the server API using a host utility', importOf('../define-intents.js'), 'src/plugins/api/index.ts'],
    ['a server plugin using the shared file operations', importOf('../files.js'), 'src/plugins/video/activate.ts'],
    ['a server plugin using the web-target normalizer', importOf('../../openers/web-target.js'), 'src/plugins/page/activate.ts'],
    ['a server plugin using the numbered-sibling writer', importOf('../../openers/numbered-sibling.js'), 'src/plugins/video/activate.ts'],
    ['a server plugin using the shared error-text formatter', importOf('../../error-text.js'), 'src/plugins/video/activate.ts'],
    ['a server plugin using the application command domains', importOf('../../shared/application-commands.js'), 'src/plugins/commands/shared.ts'],
    ['a server plugin using the shared search matcher', importOf('../../search/compile-matcher.js'), 'src/plugins/search/scan.ts'],
    ['a client plugin using its client API', importOf('../api'), 'web/src/plugins/video/index.tsx'],
    ['a client plugin using the shared plugin stylesheet', importOf('../shared.css'), 'web/src/plugins/video/index.tsx'],
    ['a client plugin using its own shared contract', importOf('@shared/plugins/video/shared'), 'web/src/plugins/video/index.tsx'],
    ['a client plugin using the shared error-text formatter', importOf('@shared/error-text'), 'web/src/plugins/video/index.tsx'],
    ['host infrastructure importing a plugin manifest', importOf('./video/manifest.js'), 'src/plugins/host.ts'],
    ['the client plugin host importing a shared contract as a type', typeImportOf('@shared/plugins/video/shared'), 'web/src/plugins/registry.tsx'],
    ['an editor plugin using its contract', importOf('../api'), 'web/src/editor/plugins/multiselect/index.ts'],
    ['an overlay plugin using its contract', importOf('../api'), 'web/src/overlay-plugins/clipboard-history/index.tsx'],
    [
      'an overlay plugin reading the capture seam',
      importOf('../../shared/clipboard-captures'), 'web/src/overlay-plugins/clipboard-history/store.ts',
    ],
  ])('allows %s at the plugin boundary', async (_name, source, filePath) => {
    expect(await boundaryMessages(source, filePath)).toEqual([]);
  });
});
