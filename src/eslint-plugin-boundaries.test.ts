import { beforeAll, describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import path from 'node:path';

// The restricted-import blocks in `eslint.plugin-boundaries.mjs` keep plugins behind their API.
// The host can import manifests and its own topic adapters. Core reaches plugin behavior through
// lazy loader maps, and the client plugin host must not pull a shared contract into the entry
// bundle. A broken regex can silently let plugin behavior into the entry bundle.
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
      'the nested API importing plugin behavior',
      importOf('../../video/activate.js'), 'src/plugins/api/topics/index.ts',
      'only a plugin manifest',
    ],
    [
      'the nested API importing the models adapter',
      importOf('../../models/topic.js'), 'src/plugins/api/topics/models.ts',
      'only a plugin manifest',
    ],
    [
      'the models plugin importing its host adapter',
      importOf('./topic.js'), 'src/plugins/models/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'another host module importing the models adapter',
      importOf('./models/topic.js'), 'src/plugins/context.ts',
      'only a plugin manifest',
    ],
    [
      'the topic registry importing models activation',
      importOf('./models/activate.js'), 'src/plugins/topics.ts',
      'only a plugin manifest',
    ],
    [
      'the models adapter importing a sibling implementation',
      importOf('./activate.js'), 'src/plugins/models/topic.ts',
      'models topic adapter',
    ],
    [
      'the models adapter importing managers at runtime',
      importOf('../../managers.js'), 'src/plugins/models/topic.ts',
      'type-only',
    ],
    [
      'the models adapter importing topic types at runtime',
      importOf('../api/topics/models.js'), 'src/plugins/models/topic.ts',
      'type-only',
    ],
    [
      'a server plugin importing the plugin host',
      importOf('../host/index.js'), 'src/plugins/video/activate.ts',
      'capabilities instead of host internals',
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
      importOf('../video/activate.js'), 'src/plugins/host/index.ts',
      'only a plugin manifest',
    ],
    [
      'another host module importing the commands topic',
      importOf('../commands/topic.js'), 'src/plugins/host/index.ts',
      'only a plugin manifest',
    ],
    [
      'the topic registry importing commands activation',
      importOf('./commands/activate.js'), 'src/plugins/topics.ts',
      'only a plugin manifest',
    ],
    [
      'the topic registry importing the commands payload',
      importOf('./commands/payload.js'), 'src/plugins/topics.ts',
      'only a plugin manifest',
    ],
    [
      'the public API importing the commands adapter',
      importOf('../commands/topic.js'), 'src/plugins/api/index.ts',
      'only a plugin manifest',
    ],
    [
      'the commands topic importing plugin activation',
      importOf('./activate.js'), 'src/plugins/commands/topic.ts',
      'commands topic adapter',
    ],
    [
      'the commands topic importing an unrelated host module',
      importOf('../../controller.js'), 'src/plugins/commands/topic.ts',
      'commands topic adapter',
    ],
    [
      'the commands topic importing managers at runtime',
      importOf('../../managers.js'), 'src/plugins/commands/topic.ts',
      'type-only',
    ],
    [
      'commands activation importing the host topic directly',
      importOf('./topic.js'), 'src/plugins/commands/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'commands activation importing the managers type',
      typeImportOf('../../managers.js'), 'src/plugins/commands/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'the commands payload importing the host topic directly',
      importOf('./topic.js'), 'src/plugins/commands/payload.ts',
      'capabilities instead of host internals',
    ],
    [
      'the commands manifest importing private topic types',
      typeImportOf('../api/topics/commands.js'), 'src/plugins/commands/manifest.ts',
      'capabilities instead of host internals',
    ],
    [
      'another plugin importing the commands topic',
      importOf('../commands/topic.js'), 'src/plugins/roles/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'another host module importing the connections topic',
      importOf('../connections/topic.js'), 'src/plugins/host/index.ts',
      'only a plugin manifest',
    ],
    [
      'the topic registry importing connections activation',
      importOf('./connections/activate.js'), 'src/plugins/topics.ts',
      'only a plugin manifest',
    ],
    [
      'the topic registry importing the connections topic rows',
      importOf('./connections/topic-rows.js'), 'src/plugins/topics.ts',
      'only a plugin manifest',
    ],
    [
      'the public API importing the connections topic',
      importOf('../connections/topic.js'), 'src/plugins/api/index.ts',
      'only a plugin manifest',
    ],
    [
      'the public API importing the connections topic actions',
      importOf('../connections/topic-actions.js'), 'src/plugins/api/index.ts',
      'only a plugin manifest',
    ],
    [
      'the public API importing the connections topic rows',
      importOf('../connections/topic-rows.js'), 'src/plugins/api/index.ts',
      'only a plugin manifest',
    ],
    [
      'the connections topic importing plugin activation',
      importOf('./activate.js'), 'src/plugins/connections/topic.ts',
      'connections topic adapter',
    ],
    [
      'the connections topic importing managers at runtime',
      importOf('../../managers.js'), 'src/plugins/connections/topic.ts',
      'type-only',
    ],
    [
      'the connections topic actions importing the message bus',
      importOf('../../bus.js'), 'src/plugins/connections/topic-actions.ts',
      'connections topic adapter',
    ],
    [
      'the connections topic actions importing managers at runtime',
      importOf('../../managers.js'), 'src/plugins/connections/topic-actions.ts',
      'type-only',
    ],
    [
      'the connections topic rows importing the topic actions',
      importOf('./topic-actions.js'), 'src/plugins/connections/topic-rows.ts',
      'connections topic adapter',
    ],
    [
      'the connections topic rows importing tab types at runtime',
      importOf('../../tab/types.js'), 'src/plugins/connections/topic-rows.ts',
      'type-only',
    ],
    [
      'connections activation importing the host topic directly',
      importOf('./topic.js'), 'src/plugins/connections/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'connections activation importing the topic actions directly',
      importOf('./topic-actions.js'), 'src/plugins/connections/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'connections activation importing the topic rows directly',
      importOf('./topic-rows.js'), 'src/plugins/connections/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'connections activation importing the connection catalog',
      importOf('../../connection/catalog.js'), 'src/plugins/connections/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'another plugin importing the connections topic',
      importOf('../connections/topic.js'), 'src/plugins/roles/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'the hosts ssh exchange importing the plugin host',
      importOf('../../host/index.js'), 'src/plugins/hosts/ssh/intents.ts',
      'capabilities instead of host internals',
    ],
    [
      'the hosts ssh exchange importing an API implementation module',
      importOf('../../api/capabilities.js'), 'src/plugins/hosts/ssh/intents.ts',
      'capabilities instead of host internals',
    ],
    [
      'the hosts ssh exchange importing another plugin',
      importOf('../../video/activate.js'), 'src/plugins/hosts/ssh/intents.ts',
      'capabilities instead of host internals',
    ],
    [
      'the hosts ssh exchange importing a core module',
      importOf('../../../ssh-manager.js'), 'src/plugins/hosts/ssh/config-file.ts',
      'capabilities instead of host internals',
    ],
    [
      'the hosts ssh exchange leaving its plugin through a nested path',
      importOf('../ssh-config/../../host/index.js'), 'src/plugins/hosts/ssh/intents.ts',
      'capabilities instead of host internals',
    ],
    [
      'hosts activation importing the plugin API by its deeper path',
      importOf('../../api/index.js'), 'src/plugins/hosts/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'another plugin importing the hosts ssh exchange',
      importOf('../hosts/ssh/intents.js'), 'src/plugins/roles/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'the hosts ssh config parser importing the shared file operations',
      importOf('../../files.js'), 'src/plugins/hosts/ssh-config/parse.ts',
      'capabilities instead of host internals',
    ],
    [
      'the launch host modules importing plugin behavior',
      importOf('../../video/activate.js'), 'src/plugins/launch/tab/index.ts',
      'a host directory may statically import only a plugin manifest',
    ],
    [
      'the launch host modules importing a similarly named plugin',
      importOf('../../launcher/payload.js'), 'src/plugins/launch/tab/index.ts',
      'a host directory may statically import only a plugin manifest',
    ],
    [
      'the launch host modules importing the commands topic',
      importOf('../../commands/topic.js'), 'src/plugins/launch/tab/remote.ts',
      'a host directory may statically import only a plugin manifest',
    ],
    [
      'host infrastructure importing a plugin named like the launch directory',
      importOf('./launcher/activate.js'), 'src/plugins/context.ts',
      'host plugin infrastructure may statically import only a plugin manifest',
    ],
    [
      'a server plugin importing the launch host modules',
      importOf('../launch/tab/index.js'), 'src/plugins/shell/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'a server plugin importing a launch host type',
      typeImportOf('../launch/tab/index.js'), 'src/plugins/launcher/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'the hosts ssh exchange importing the launch host modules',
      importOf('../../launch/tab/index.js'), 'src/plugins/hosts/ssh/intents.ts',
      'capabilities instead of host internals',
    ],
    [
      'the origin host modules importing behavior from the plugin whose manifest they read',
      importOf('../agent-monitor/activate.js'), 'src/plugins/origin/workspace.ts',
      'a host directory may statically import only a plugin manifest',
    ],
    [
      'a server plugin importing the origin host modules',
      importOf('../origin/workspace.js'), 'src/plugins/agent-monitor/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'a server plugin importing an origin host type',
      typeImportOf('../origin/workspace.js'), 'src/plugins/agent-monitor/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'the hosts ssh exchange importing the origin host modules',
      importOf('../../origin/workspace.js'), 'src/plugins/hosts/ssh/intents.ts',
      'capabilities instead of host internals',
    ],
    [
      'a core importer of the origin host modules importing plugin behavior',
      importOf('../../plugins/agent-monitor/activate.js'), 'src/file/navigator/serve-directory.ts',
      'through src/plugins/loaders.ts',
    ],
    [
      'the remote host modules importing plugin behavior',
      importOf('../search/activate.js'), 'src/plugins/remote/capabilities.ts',
      'a host directory may statically import only a plugin manifest',
    ],
    [
      'a server plugin importing the remote host modules',
      importOf('../remote/resources.js'), 'src/plugins/search/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'a server plugin importing a remote host type',
      typeImportOf('../remote/resources.js'), 'src/plugins/search/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'a server plugin importing the core remote modules',
      importOf('../../remote/attach.js'), 'src/plugins/search/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'the hosts ssh exchange importing the remote host modules',
      importOf('../../remote/resources.js'), 'src/plugins/hosts/ssh/intents.ts',
      'capabilities instead of host internals',
    ],
    [
      'the hosts ssh exchange importing the core remote modules',
      importOf('../../../remote/attach.js'), 'src/plugins/hosts/ssh/intents.ts',
      'capabilities instead of host internals',
    ],
    [
      'the search scope modules importing the plugin host',
      importOf('../../host/index.js'), 'src/plugins/search/scope/files.ts',
      'capabilities instead of host internals',
    ],
    [
      'the search scope modules importing the shared file operations',
      importOf('../../files.js'), 'src/plugins/search/scope/files.ts',
      'capabilities instead of host internals',
    ],
    [
      'the search scope modules importing an API implementation module',
      importOf('../../api/capabilities.js'), 'src/plugins/search/scope/files.ts',
      'capabilities instead of host internals',
    ],
    [
      'the search scope modules importing another plugin',
      importOf('../../video/activate.js'), 'src/plugins/search/scope/gone.ts',
      'capabilities instead of host internals',
    ],
    [
      'the search scope modules importing the remote host modules',
      importOf('../../remote/resources.js'), 'src/plugins/search/scope/ride.ts',
      'capabilities instead of host internals',
    ],
    [
      'the search scope modules importing a core module',
      importOf('../../../managers.js'), 'src/plugins/search/scope/index.ts',
      'capabilities instead of host internals',
    ],
    [
      'the search scope modules importing another shared search module',
      importOf('../../../search/search-files.js'), 'src/plugins/search/scope/files.ts',
      'capabilities instead of host internals',
    ],
    [
      'the search scope modules importing the shared search types at runtime',
      importOf('../../../search/types.js'), 'src/plugins/search/scope/files.ts',
      'type-only',
    ],
    [
      'the search scope modules leaving their plugin through a nested path',
      importOf('../scope/../../host/index.js'), 'src/plugins/search/scope/index.ts',
      'capabilities instead of host internals',
    ],
    [
      'another plugin importing the search scope modules',
      importOf('../search/scope/index.js'), 'src/plugins/roles/activate.ts',
      'capabilities instead of host internals',
    ],
    [
      'host infrastructure importing the search scope modules',
      importOf('../search/scope/index.js'), 'src/plugins/host/index.ts',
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
    ['host infrastructure importing an API module', importOf('../api/capabilities.js'), 'src/plugins/host/index.ts'],
    ['the server API using a host utility', importOf('../define-intents.js'), 'src/plugins/api/index.ts'],
    ['the public API using its topic contract', importOf('./topics/index.js'), 'src/plugins/api/index.ts'],
    ['the nested API using core model types', typeImportOf('../../../models/groups.js'), 'src/plugins/api/topics/models.ts'],
    ['the host using its disposal helper', importOf('./host/dispose.js'), 'src/plugins/teardown.ts'],
    ['the topic registry using the models adapter', importOf('./models/topic.js'), 'src/plugins/topics.ts'],
    ['the models adapter using the message bus', importOf('../../bus.js'), 'src/plugins/models/topic.ts'],
    ['the models adapter using manager types', typeImportOf('../../managers.js'), 'src/plugins/models/topic.ts'],
    ['the models adapter using its contract', typeImportOf('../api/topics/models.js'), 'src/plugins/models/topic.ts'],
    ['the models plugin using its host API', importOf('../api/index.js'), 'src/plugins/models/activate.ts'],
    ['the topic registry using the commands adapter', importOf('./commands/topic.js'), 'src/plugins/topics.ts'],
    ['the commands topic using manager types', typeImportOf('../../managers.js'), 'src/plugins/commands/topic.ts'],
    ['the commands topic using bus types', typeImportOf('../../bus.js'), 'src/plugins/commands/topic.ts'],
    ['the commands topic using the command resolver', importOf('../../application-commands.js'), 'src/plugins/commands/topic.ts'],
    ['the commands topic using its contract', typeImportOf('../api/topics/commands.js'), 'src/plugins/commands/topic.ts'],
    ['the topic registry using the connections adapter', importOf('./connections/topic.js'), 'src/plugins/topics.ts'],
    ['the connections topic using manager types', typeImportOf('../../managers.js'), 'src/plugins/connections/topic.ts'],
    ['the connections topic using the message bus', importOf('../../bus.js'), 'src/plugins/connections/topic.ts'],
    ['the connections topic using its contract', typeImportOf('../api/topics/connections.js'), 'src/plugins/connections/topic.ts'],
    ['the connections actions using their contract', typeImportOf('../api/topics/connections.js'), 'src/plugins/connections/topic-actions.ts'],
    ['the connections topic using its actions', importOf('./topic-actions.js'), 'src/plugins/connections/topic.ts'],
    ['the connections topic using its rows', importOf('./topic-rows.js'), 'src/plugins/connections/topic.ts'],
    ['the connections topic actions using the connection list', importOf('../../connection/list.js'), 'src/plugins/connections/topic-actions.ts'],
    ['the connections topic actions using the rows', importOf('./topic-rows.js'), 'src/plugins/connections/topic-actions.ts'],
    ['the connections topic rows using the connection catalog', importOf('../../connection/catalog.js'), 'src/plugins/connections/topic-rows.ts'],
    ['the connections topic rows using tab types', typeImportOf('../../tab/types.js'), 'src/plugins/connections/topic-rows.ts'],
    ['the hosts ssh exchange using its host API', importOf('../../api/index.js'), 'src/plugins/hosts/ssh/intents.ts'],
    ['the hosts ssh exchange using the shared file operations', importOf('../../files.js'), 'src/plugins/hosts/ssh/config-file.ts'],
    ['the hosts ssh exchange using its plugin catalog', importOf('../hosts-file.js'), 'src/plugins/hosts/ssh/intents.ts'],
    ['the hosts ssh exchange using its plugin ssh config parser', importOf('../ssh-config/parse.js'), 'src/plugins/hosts/ssh/intents.ts'],
    ['the hosts ssh exchange using a sibling module', importOf('./config-target.js'), 'src/plugins/hosts/ssh/intents.ts'],
    ['hosts activation using the ssh exchange', importOf('./ssh/intents.js'), 'src/plugins/hosts/activate.ts'],
    ['the search scope modules using their host API', typeImportOf('../../api/index.js'), 'src/plugins/search/scope/index.ts'],
    ['the search scope modules using their plugin scan', typeImportOf('../scan.js'), 'src/plugins/search/scope/files.ts'],
    ['the search scope modules using the shared search types', typeImportOf('../../../search/types.js'), 'src/plugins/search/scope/files.ts'],
    ['the search scope modules using a sibling module', importOf('./index.js'), 'src/plugins/search/scope/ride.ts'],
    ['the search session using the scope modules', importOf('./scope/index.js'), 'src/plugins/search/session.ts'],
    ['host infrastructure using the launch capability', importOf('./launch/tab/index.js'), 'src/plugins/context.ts'],
    ['host infrastructure using a launch type', typeImportOf('./launch/tab/index.js'), 'src/plugins/invoke.ts'],
    ['the launch host modules using the remote launcher', importOf('../../../harness/remote-launch.js'), 'src/plugins/launch/tab/remote.ts'],
    ['the launch host modules using the workspace manager', importOf('../../../workspace/manager.js'), 'src/plugins/launch/tab/index.ts'],
    ['the launch host modules using a host utility', importOf('../../run-allocation.js'), 'src/plugins/launch/tab/index.ts'],
    ['the launch host modules using an API module', importOf('../../api/capabilities.js'), 'src/plugins/launch/tab/remote-reuse.ts'],
    ['the launch host modules using a sibling module', importOf('./label.js'), 'src/plugins/launch/tab/index.ts'],
    ['the launch host modules importing a plugin manifest', importOf('../../video/manifest.js'), 'src/plugins/launch/tab/index.ts'],
    ['host infrastructure using the origin resolver', importOf('./origin/workspace.js'), 'src/plugins/line-capabilities.ts'],
    ['the origin host modules using tab types', typeImportOf('../../tab/types.js'), 'src/plugins/origin/workspace.ts'],
    ['the origin host modules using the remote file cache', importOf('../../file/navigator/remote/file-cache.js'), 'src/plugins/origin/workspace-kinds.ts'],
    ['the origin host modules using an API module', typeImportOf('../api/origin-tab.js'), 'src/plugins/origin/workspace-records.ts'],
    ['the origin host modules using a sibling module', importOf('./workspace-records.js'), 'src/plugins/origin/workspace-kinds.ts'],
    ['the origin host modules importing a plugin manifest', importOf('../agent-monitor/manifest.js'), 'src/plugins/origin/workspace.ts'],
    ['core using the origin resolver', importOf('../../plugins/origin/workspace.js'), 'src/file/navigator/serve-directory.ts'],
    ['core using the origin workspace records', importOf('../../plugins/origin/workspace-records.js'), 'src/file/navigator/reveal-editor.ts'],
    ['host infrastructure using the remote resource owner', importOf('../remote/resources.js'), 'src/plugins/host/index.ts'],
    ['host infrastructure using a remote resource type', typeImportOf('./remote/resources.js'), 'src/plugins/invoke.ts'],
    ['host infrastructure using the core remote modules', importOf('../../remote/attach.js'), 'src/plugins/host/index.ts'],
    ['another host directory using the remote resource owner', importOf('../../remote/resources.js'), 'src/plugins/launch/tab/index.ts'],
    ['the remote host modules using the core remote channel', typeImportOf('../../remote/channel/index.js'), 'src/plugins/remote/resources.ts'],
    ['the remote host modules using the remote filesystem port', importOf('../../file/navigator/remote/port/index.js'), 'src/plugins/remote/resources.ts'],
    ['the remote host modules using an API module', typeImportOf('../api/index.js'), 'src/plugins/remote/join-capabilities.ts'],
    ['the remote host modules using a sibling module', importOf('./resources.js'), 'src/plugins/remote/capabilities.ts'],
    ['the remote host modules importing a plugin manifest', importOf('../search/manifest.js'), 'src/plugins/remote/capabilities.ts'],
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
    ['host infrastructure importing a plugin manifest', importOf('../video/manifest.js'), 'src/plugins/host/index.ts'],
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
