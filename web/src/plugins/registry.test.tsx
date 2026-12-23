import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { IMAGE_PAYLOAD_SCHEMA_VERSION } from '@shared/plugins/image/shared';
import { MARKDOWN_PAYLOAD_SCHEMA_VERSION } from '@shared/plugins/markdown/shared';
import { MODELS_PAYLOAD_SCHEMA_VERSION, isModelsPayload } from '@shared/plugins/models/shared';
import { PDF_PAYLOAD_SCHEMA_VERSION } from '@shared/plugins/pdf/shared';
import { SCHEDULES_PAYLOAD_SCHEMA_VERSION } from '@shared/plugins/schedules/shared';
import { SCRIPTS_PAYLOAD_SCHEMA_VERSION, isScriptsPayload } from '@shared/plugins/scripts/shared';
import { VIDEO_PAYLOAD_SCHEMA_VERSION } from '@shared/plugins/video/shared';
import { CONVERSATIONS_PAYLOAD_SCHEMA_VERSION } from '@shared/plugins/conversations/shared';
import { CONNECTIONS_PAYLOAD_SCHEMA_VERSION } from '@shared/plugins/connections/shared';
import { DIFF_PAYLOAD_SCHEMA_VERSION } from '@shared/plugins/diff/shared';
import { HOSTS_PAYLOAD_SCHEMA_VERSION, isHostsPayload } from '@shared/plugins/hosts/shared';
import { SQL_PAYLOAD_SCHEMA_VERSION } from '@shared/plugins/sql/shared';
import { SHELL_PAYLOAD_SCHEMA_VERSION } from '@shared/plugins/shell/shared';
import { SEARCH_PAYLOAD_SCHEMA_VERSION } from '@shared/plugins/search/shared';
import { SERVE_PAYLOAD_SCHEMA_VERSION } from '@shared/plugins/serve/shared';
import { ROLES_PAYLOAD_SCHEMA_VERSION } from '@shared/plugins/roles/shared';
import { COMMANDS_PAYLOAD_SCHEMA_VERSION, isCommandsPayload } from '@shared/plugins/commands/shared';
import { clientPluginLoaders, clientPluginRegistry } from './registry';
import { isConnectionsPayload } from './connections/payload';

// The registry hardcodes each plugin's payload schema version so importing a shared contract cannot
// pull plugin guards into the entry bundle. That duplication is only safe while something checks it,
// which is this file's whole job — a test never ships to the browser, so it may import freely.
describe('client plugin registry', () => {
  it.each(['fixture-v1', 'fixture-v2'])('does not register or load %s in production', (id) => {
    expect(clientPluginRegistry.has(id)).toBe(false);
    expect(clientPluginLoaders).not.toHaveProperty(id);
  });

  it('pins every registered schema literal to its plugin\'s own constant', () => {
    expect(clientPluginRegistry.get('image')?.schemaVersion).toBe(IMAGE_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('conversations')?.schemaVersion)
      .toBe(CONVERSATIONS_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('connections')?.schemaVersion).toBe(CONNECTIONS_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('connections')?.schemaVersion).toBe(2);
    expect(clientPluginRegistry.get('diff')?.schemaVersion).toBe(DIFF_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('hosts')?.schemaVersion).toBe(HOSTS_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('markdown')?.schemaVersion).toBe(MARKDOWN_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('models')?.schemaVersion).toBe(MODELS_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('commands')?.schemaVersion).toBe(COMMANDS_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('roles')?.schemaVersion).toBe(ROLES_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('pdf')?.schemaVersion).toBe(PDF_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('schedules')?.schemaVersion).toBe(SCHEDULES_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('scripts')?.schemaVersion).toBe(SCRIPTS_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('search')?.schemaVersion).toBe(SEARCH_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('serve')?.schemaVersion).toBe(SERVE_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('shell')?.schemaVersion).toBe(SHELL_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('shell')?.schemaVersion).toBe(5);
    expect(clientPluginRegistry.get('sql')?.schemaVersion).toBe(SQL_PAYLOAD_SCHEMA_VERSION);
    expect(clientPluginRegistry.get('video')?.schemaVersion).toBe(VIDEO_PAYLOAD_SCHEMA_VERSION);
  });

  it('registers exactly the plugins it declares loaders for', () => {
    expect([...clientPluginRegistry.keys()].toSorted((a, b) => a.localeCompare(b)))
      .toEqual(Object.keys(clientPluginLoaders).toSorted((a, b) => a.localeCompare(b)));
  });

  // Each entry now imports its own stylesheet, so a stylesheet that is missing, misnamed, or reaches
  // for a path the plugin import boundary rejects breaks that plugin's loader rather than showing up
  // as a silently unstyled tab the first time somebody opens it.
  it('loads every plugin entry with its stylesheet imports resolved', async () => {
    for (const [id, load] of Object.entries(clientPluginLoaders)) {
      const module = await load();

      expect(module.default, `component of the ${id} plugin`).toBeTypeOf('function');
      expect(module.isPayload, `payload guard of the ${id} plugin`).toBeTypeOf('function');
    }
  });

  // The guard runs in the entry's own lazy chunk, before the component below it renders, so this asks
  // the entry itself rather than the source module: a payload shape the tab would crash on has to be
  // refused here, not discovered by `Object.entries(...).map` inside the rendered tree.
  it('refuses a roles payload whose model catalog is not lists of strings', async () => {
    const { isPayload } = await clientPluginLoaders.roles();
    const payload = (catalog: unknown) => ({
      roles: [], nativeCommands: [], commandRestrictions: {}, source: 'home',
      path: '/home/me/.janissary/roles.json', catalog,
    });

    expect(isPayload(payload({ models: { codex: ['gpt-6-sol'] }, efforts: ['low'] }))).toBe(true);
    expect(isPayload(payload({ models: { codex: 'gpt-6-sol' }, efforts: ['low'] }))).toBe(false);
    expect(isPayload(payload({ models: { codex: ['gpt-6-sol', 7] }, efforts: ['low'] }))).toBe(false);
  });

  it('reaches the scripts entry only through a dynamic import', () => {
    const source = readFileSync('web/src/plugins/registry.tsx', 'utf8');
    const statics = [...source.matchAll(/^import\s[^;]*?from\s+'(?<path>[^']+)'/gmu)]
      .map((match) => match.groups?.path ?? '');
    expect(statics.filter((path) => path.includes('scripts'))).toEqual([]);
    expect(source).toContain("scripts: () => import('./scripts/index')");
  });

  it('resolves the scripts entry to the shared payload guard', async () => {
    const { isPayload } = await clientPluginLoaders.scripts();
    expect(isPayload).toBe(isScriptsPayload);
  });

  it('reaches the connections entry only through its literal dynamic import', () => {
    const source = readFileSync('web/src/plugins/registry.tsx', 'utf8');
    const statics = [...source.matchAll(/^import\s[^;]*?from\s+'(?<path>[^']+)'/gmu)]
      .map((match) => match.groups?.path ?? '');
    expect(statics.filter((path) => path.includes('connections'))).toEqual([]);
    expect(source).toContain("connections: () => import('./connections/index')");
  });

  it('resolves the connections entry to the shared payload guard', async () => {
    const { isPayload } = await clientPluginLoaders.connections();
    expect(isPayload).toBe(isConnectionsPayload);
  });

  it('reaches the models entry only through its literal dynamic import', () => {
    const source = readFileSync('web/src/plugins/registry.tsx', 'utf8');
    const statics = [...source.matchAll(/^import\s[^;]*?from\s+'(?<path>[^']+)'/gmu)]
      .map((match) => match.groups?.path ?? '');
    expect(statics.filter((path) => path.includes('models'))).toEqual([]);
    expect(source).toContain("models: () => import('./models/index')");
  });

  it('pins and resolves the models entry to its shared payload guard', async () => {
    expect(clientPluginRegistry.get('models')?.schemaVersion).toBe(MODELS_PAYLOAD_SCHEMA_VERSION);
    const { isPayload } = await clientPluginLoaders.models();
    expect(isPayload).toBe(isModelsPayload);
  });

  it('resolves the commands entry to the shared payload guard', async () => {
    expect(clientPluginRegistry.get('commands')?.schemaVersion).toBe(COMMANDS_PAYLOAD_SCHEMA_VERSION);
    const { isPayload } = await clientPluginLoaders.commands();
    expect(isPayload).toBe(isCommandsPayload);
  });

  it('reaches the hosts entry only through its literal dynamic import', () => {
    const source = readFileSync('web/src/plugins/registry.tsx', 'utf8');
    const statics = [...source.matchAll(/^import\s[^;]*?from\s+'(?<path>[^']+)'/gmu)]
      .map((match) => match.groups?.path ?? '');
    expect(statics.filter((path) => path.includes('hosts'))).toEqual([]);
    expect(source).toContain("hosts: () => import('./hosts/index')");
  });

  it('pins and resolves the hosts entry to its shared payload guard', async () => {
    expect(clientPluginRegistry.get('hosts')?.schemaVersion).toBe(HOSTS_PAYLOAD_SCHEMA_VERSION);
    const { isPayload } = await clientPluginLoaders.hosts();
    expect(isPayload).toBe(isHostsPayload);
  });
});
