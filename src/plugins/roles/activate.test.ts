import { describe, expect, it, vi } from 'vitest';
import type * as FileSystem from 'node:fs';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  TabPluginRejection,
  type TabPluginIntent,
  type TabPluginPayload,
  type TabPluginServerCapabilities,
  type TabPluginTabUpdate,
} from '../api/index.js';
import { activate } from './activate.js';
import { DEFAULT_ROLES } from './default-roles.js';
import { readRolesFile, writeRolesFile } from './roles-file.js';
import {
  isRolesPayload, NATIVE_ACP_COMMANDS, type LaunchCatalog, type RoleEntry, type RolesPayload,
} from './shared.js';

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof FileSystem>();
  return { ...actual, renameSync: vi.fn(actual.renameSync) };
});

const CATALOG: LaunchCatalog = {
  models: {
    codex: ['gpt-6-sol', 'gpt-6-luna', 'first', 'second', 'same', 'hidden-model'],
    claude: ['claude-opus-5-5', 'claude-haiku-4-5', 'third'],
    opencode: ['opencode-go/deepseek-v4.1-flash'],
  },
  efforts: ['low', 'xhigh'],
};

type WrittenFile = Record<string, { description: string; entries: Array<{ model: string }>; commands: string[] }>;

function fixture(): {
  home: string;
  capabilities: TabPluginServerCapabilities;
  opened: Array<{ key: string; value: TabPluginPayload }>;
  updated: Array<{ key: string; value: TabPluginTabUpdate }>;
  root: string;
  events: string[];
  topicDataCalls: string[];
  topicAction: ReturnType<typeof vi.fn>;
  setCommands(value: unknown): void;
  setRoot(root: string): void;
  setCatalog(catalog: LaunchCatalog): void;
} {
  const base = mkdtempSync(path.join(tmpdir(), 'janus-roles-activate-'));
  const home = path.join(base, 'home');
  const root = path.join(base, 'project');
  let activeRoot = root;
  let catalog = CATALOG;
  let commandsData: unknown = { commands: [], source: 'default', path: '' };
  mkdirSync(home, { recursive: true });
  mkdirSync(root, { recursive: true });
  const opened: Array<{ key: string; value: TabPluginPayload }> = [];
  const updated: Array<{ key: string; value: TabPluginTabUpdate }> = [];
  const events: string[] = [];
  const topicDataCalls: string[] = [];
  const topicAction = vi.fn();
  const capabilities = {
    originTab: () => ({ label: 'x', cwd: activeRoot, root: activeRoot }),
    openOrFocusTab: (key: string, make: () => TabPluginPayload) => {
      events.push(`open:${key}`);
      opened.push({ key, value: make() });
    },
    updateTab: (key: string, make: () => TabPluginTabUpdate) => {
      events.push(`update:${key}`);
      updated.push({ key, value: make() });
    },
    harnessLaunchCatalog: () => catalog,
    topicData: (topic: string) => {
      topicDataCalls.push(topic);
      events.push(`topicData:${topic}`);
      return commandsData;
    },
    topicAction,
    rejectRequest: (reason: string): never => { throw new TabPluginRejection(reason); },
    reportFailure: (reason: unknown): never => { throw new Error(String(reason)); },
  } as unknown as TabPluginServerCapabilities;
  return {
    home, root, capabilities, opened, updated, events, topicDataCalls, topicAction,
    setCommands: (value) => { commandsData = value; },
    setRoot: (value) => { activeRoot = value; },
    setCatalog: (value) => { catalog = value; },
  };
}

const rolesPath = (home: string) => path.join(home, '.janissary', 'roles.json');

const roleNames = (home: string): string[] =>
  Object.keys(JSON.parse(readFileSync(rolesPath(home), 'utf8')) as Record<string, unknown>);

// A tab payload of the shape the tab really holds, so an intent is dispatched through the plugin's
// own guard exactly as a client's would be.
const payloadFor = (home: string, source: RolesPayload['source'] = 'home'): RolesPayload => ({
  roles: [],
  nativeCommands: [...NATIVE_ACP_COMMANDS],
  commandRestrictions: {},
  source,
  path: rolesPath(home),
  catalog: CATALOG,
});

function send(
  activation: ReturnType<typeof activate>,
  name: string,
  payload: unknown,
  capabilities: TabPluginServerCapabilities,
  tabPayload: RolesPayload,
): unknown {
  const request: TabPluginIntent = { tab: 'roles', intent: name, payload, tabPayload };
  return activation.intent(request, capabilities);
}

function entriesFixture(entries: RoleEntry[]) {
  const result = fixture();
  writeRolesFile(rolesPath(result.home), [{ name: 'research', description: 'Research.', entries, commands: [] }]);
  const activation = activate(result.home);
  const tab = payloadFor(result.home);
  const stored = () => readRolesFile(result.home, result.capabilities.originTab()!.root).roles[0].entries;
  return { ...result, activation, tab, stored };
}

const CHOICES: RoleEntry[] = [
  { harness: 'codex', model: 'first', effort: 'low' },
  { harness: 'codex', model: 'second' },
  { harness: 'claude', model: 'third', effort: 'xhigh' },
];

const staleMessage = 'The entries of role "research" changed elsewhere — retry the edit on the current list. Nothing was written.';

const RESTRICTED_COMMANDS = {
  commands: [
    { name: 'db sqlite query', effectiveEnabled: false, effectiveAgentAccess: false },
    { name: 'browser goto', effectiveEnabled: true, effectiveAgentAccess: false },
    { name: 'browser content', effectiveEnabled: true, effectiveAgentAccess: true },
    { name: 'clear', effectiveEnabled: false, effectiveAgentAccess: false },
  ],
  source: 'project',
  path: '/project/.janissary/commands.json',
};

const RESTRICTIONS = {
  'db sqlite query': 'application-wide',
  'browser goto': 'agents',
} as const;

const commandsNotification = {
  topic: 'commands',
  data: { commands: [], source: 'default', path: '' },
  tabs: ['roles'],
} as const;

describe('the roles command', () => {
  it('opens the singleton tab with the roles, the file in effect, and the catalog', () => {
    const { home, capabilities, opened } = fixture();
    const activation = activate(home);

    activation.command?.('', capabilities);

    expect(opened).toHaveLength(1);
    expect(opened[0].key).toBe('roles');
    expect(opened[0].value.title).toBe('roles');
    const payload = opened[0].value.payload as RolesPayload;
    expect(isRolesPayload(payload)).toBe(true);
    expect(payload.roles).toEqual([...DEFAULT_ROLES]);
    expect(payload.source).toBe('home');
    expect(payload.path).toBe(rolesPath(home));
    expect(payload.catalog).toEqual(CATALOG);
    expect(payload.nativeCommands).toEqual(NATIVE_ACP_COMMANDS);
  });

  it('answers an argument with a usage refusal and opens nothing', () => {
    const { home, capabilities, opened } = fixture();
    const activation = activate(home);

    expect(() => activation.command?.('left', capabilities)).toThrow('Usage: roles');
    expect(opened).toEqual([]);
  });

  it('marks unavailable entries in a copied payload without changing the roles file', () => {
    const { home, root, capabilities, opened, setCatalog } = fixture();
    const filePath = path.join(root, '.janissary', 'roles.json');
    mkdirSync(path.dirname(filePath), { recursive: true });
    const roles = [{
      name: 'research', description: 'Research.', commands: [], entries: [
        { harness: 'codex', model: 'gpt-6-sol' },
        { harness: 'codex', model: 'hidden-model' },
        { harness: 'codex', model: 'disabled-model' },
        { harness: 'constructor', model: 'prototype-model' },
      ],
    }];
    writeRolesFile(filePath, roles);
    const before = readFileSync(filePath, 'utf8');
    setCatalog({
      models: { codex: ['gpt-6-sol', 'hidden-model'] }, efforts: ['low'],
    });

    activate(home).command?.('', capabilities);

    const payload = opened[0].value.payload as RolesPayload;
    expect(payload.roles[0].entries).toEqual([
      { harness: 'codex', model: 'gpt-6-sol' },
      { harness: 'codex', model: 'hidden-model' },
      { harness: 'codex', model: 'disabled-model', missing: true },
      { harness: 'constructor', model: 'prototype-model', missing: true },
    ]);
    expect(readFileSync(filePath, 'utf8')).toBe(before);
  });
});

describe('models topic deliveries', () => {
  const notification = {
    topic: 'models',
    data: { groups: [], refreshing: false },
    tabs: ['roles'],
  } as const;

  it('captures roots before queued edits and republishes each delivery from the latest command or intent root', async () => {
    const { home, root: firstRoot, capabilities, updated, setRoot, setCatalog } = fixture();
    const secondRoot = path.join(home, 'second-project');
    mkdirSync(secondRoot, { recursive: true });
    const firstPath = path.join(firstRoot, '.janissary', 'roles.json');
    const secondPath = path.join(secondRoot, '.janissary', 'roles.json');
    const startingRoles = (name: string) => [{ name, description: `${name}.`, entries: [], commands: [] }];
    writeRolesFile(firstPath, startingRoles('first-root'));
    writeRolesFile(secondPath, startingRoles('second-root'));
    const activation = activate(home);

    setRoot(firstRoot);
    activation.command?.('', capabilities);
    setRoot(firstRoot);
    const firstEdit = send(activation, 'add-role', { name: 'first-intent' }, capabilities, payloadFor(home));
    setRoot(secondRoot);
    const secondEdit = send(activation, 'add-role', { name: 'second-intent' }, capabilities, payloadFor(home));
    await Promise.all([firstEdit, secondEdit]);

    expect(readRolesFile(home, firstRoot).roles.map(({ name }) => name)).toContain('first-intent');
    expect(readRolesFile(home, firstRoot).roles.map(({ name }) => name)).not.toContain('second-intent');
    expect(readRolesFile(home, secondRoot).roles.map(({ name }) => name)).toContain('second-intent');
    expect(readRolesFile(home, secondRoot).roles.map(({ name }) => name)).not.toContain('first-intent');

    const firstBefore = readFileSync(firstPath, 'utf8');
    const secondBefore = readFileSync(secondPath, 'utf8');
    const refreshedCatalog: LaunchCatalog = { models: { claude: ['claude-opus-5-5'] }, efforts: ['max'] };
    setCatalog(refreshedCatalog);
    setRoot(firstRoot);
    activation.notify?.(notification, capabilities);

    const fromIntent = updated.at(-1)!.value.payload as RolesPayload;
    expect(fromIntent.path).toBe(secondPath);
    expect(fromIntent.roles.map(({ name }) => name)).toContain('second-intent');
    expect(fromIntent.catalog).toEqual(refreshedCatalog);
    expect(readFileSync(firstPath, 'utf8')).toBe(firstBefore);
    expect(readFileSync(secondPath, 'utf8')).toBe(secondBefore);

    setRoot(firstRoot);
    activation.command?.('', capabilities);
    const nextCatalog: LaunchCatalog = { models: { codex: ['gpt-6-sol'] }, efforts: ['low'] };
    setCatalog(nextCatalog);
    setRoot(secondRoot);
    activation.notify?.(notification, capabilities);

    const fromCommand = updated.at(-1)!.value.payload as RolesPayload;
    expect(fromCommand.path).toBe(firstPath);
    expect(fromCommand.roles.map(({ name }) => name)).toContain('first-intent');
    expect(fromCommand.catalog).toEqual(nextCatalog);
    expect(readFileSync(firstPath, 'utf8')).toBe(firstBefore);
    expect(readFileSync(secondPath, 'utf8')).toBe(secondBefore);
  });
});

describe('commands topic deliveries', () => {
  it('reads the commands snapshot before opening and maps its restrictions', () => {
    const { home, capabilities, opened, events, topicDataCalls, setCommands } = fixture();
    const activation = activate(home);
    setCommands(RESTRICTED_COMMANDS);

    activation.command?.('', capabilities);

    expect(events.slice(0, 2)).toEqual(['topicData:commands', 'open:roles']);
    expect(topicDataCalls).toEqual(['commands']);
    const payload = opened[0].value.payload as RolesPayload;
    expect(payload.nativeCommands).toEqual(NATIVE_ACP_COMMANDS);
    expect(payload.commandRestrictions).toEqual(RESTRICTIONS);
  });

  it('opens the empty slice with no restrictions', () => {
    const { home, capabilities, opened } = fixture();

    activate(home).command?.('', capabilities);

    expect((opened[0].value.payload as RolesPayload).commandRestrictions).toEqual({});
  });

  it('reports invalid commands topic data and opens nothing', () => {
    const { home, capabilities, opened, setCommands } = fixture();
    setCommands({ commands: 'not a list' });

    expect(() => activate(home).command?.('', capabilities)).toThrow('invalid commands topic data');
    expect(opened).toEqual([]);
  });

  it('keeps the last restrictions when a commands notification carries invalid data', () => {
    const { home, capabilities, updated, setCommands } = fixture();
    const activation = activate(home);
    setCommands(RESTRICTED_COMMANDS);
    activation.command?.('', capabilities);
    const afterOpen = updated.length;
    setCommands({ commands: 'not a list' });

    expect(() => activation.notify?.(commandsNotification, capabilities)).not.toThrow();

    expect(updated).toHaveLength(afterOpen + 1);
    expect((updated.at(-1)!.value.payload as RolesPayload).commandRestrictions).toEqual(RESTRICTIONS);
  });

  it('publishes nothing for invalid commands data before any restrictions were accepted', () => {
    const { home, capabilities, updated, setCommands } = fixture();
    setCommands({ commands: 'not a list' });

    activate(home).notify?.(commandsNotification, capabilities);

    expect(updated).toEqual([]);
  });

  it('repaints from the current snapshot on a commands notification without a title or a write', () => {
    const { home, capabilities, updated, setCommands } = fixture();
    const activation = activate(home);
    activation.command?.('', capabilities);
    const before = readFileSync(rolesPath(home), 'utf8');
    const afterOpen = updated.length;
    setCommands(RESTRICTED_COMMANDS);

    activation.notify?.(commandsNotification, capabilities);

    expect(updated).toHaveLength(afterOpen + 1);
    const update = updated.at(-1)!;
    expect(update.key).toBe('roles');
    expect(update.value.title).toBeUndefined();
    expect((update.value.payload as RolesPayload).commandRestrictions).toEqual(RESTRICTIONS);
    expect(readFileSync(rolesPath(home), 'utf8')).toBe(before);

    const afterCommands = updated.length;
    activation.notify?.({ topic: 'schedules', data: [], tabs: ['roles'] }, capabilities);
    expect(updated).toHaveLength(afterCommands);
  });

  it('stores and republishes a command that is currently restricted', async () => {
    const { home, capabilities, updated, setCommands } = fixture();
    const activation = activate(home);
    setCommands(RESTRICTED_COMMANDS);
    activation.command?.('', capabilities);

    await send(activation, 'add-command', { role: 'research', command: 'browser goto' }, capabilities, payloadFor(home));

    const stored = readRolesFile(home, capabilities.originTab()!.root).roles
      .find(({ name }) => name === 'research')!;
    expect(stored.commands).toContain('browser goto');
    const payload = updated.at(-1)!.value.payload as RolesPayload;
    expect(payload.nativeCommands).toContain('browser goto');
    expect(payload.roles.find(({ name }) => name === 'research')?.commands).toContain('browser goto');
    expect(payload.commandRestrictions).toEqual(RESTRICTIONS);
  });

  it('never asks the commands topic for an action or a refresh', async () => {
    const { home, capabilities, topicAction, setCommands } = fixture();
    const activation = activate(home);
    setCommands(RESTRICTED_COMMANDS);
    activation.command?.('', capabilities);
    activation.notify?.(commandsNotification, capabilities);

    await send(activation, 'add-command', { role: 'research', command: 'browser goto' }, capabilities, payloadFor(home));

    expect(topicAction).not.toHaveBeenCalled();
  });
});

describe('editing roles through intents', () => {
  it('serializes command grants through the edit queue and accepts duplicate add and absent remove as no-ops', async () => {
    const { home, capabilities, updated } = fixture();
    const activation = activate(home);
    activation.command?.('', capabilities);
    const tab = payloadFor(home);
    const initialWrites = vi.mocked(renameSync).mock.calls.length;

    await Promise.all([
      send(activation, 'add-command', { role: 'research', command: 'future command' }, capabilities, tab),
      send(activation, 'add-command', { role: 'research', command: 'browser goto' }, capabilities, tab),
    ]);

    const stored = readRolesFile(home, capabilities.originTab()!.root).roles.find(({ name }) => name === 'research')!;
    expect(stored.commands).toEqual(['roles list', 'future command', 'browser goto']);
    expect((updated.at(-1)!.value.payload as RolesPayload).roles.find(({ name }) => name === 'research')?.commands)
      .toEqual(stored.commands);
    expect(vi.mocked(renameSync).mock.calls.length - initialWrites).toBe(2);
    expect(updated).toHaveLength(2);

    const beforeNoOps = readFileSync(rolesPath(home), 'utf8');
    await send(activation, 'add-command', { role: 'research', command: 'future command' }, capabilities, tab);
    await send(activation, 'remove-command', { role: 'research', command: 'not granted' }, capabilities, tab);

    expect(readFileSync(rolesPath(home), 'utf8')).toBe(beforeNoOps);
    expect(vi.mocked(renameSync).mock.calls.length - initialWrites).toBe(2);
    expect(updated).toHaveLength(2);
  });

  it('removes every duplicate copy of a granted command', async () => {
    const { home, capabilities, updated } = fixture();
    writeRolesFile(rolesPath(home), [{
      name: 'research', description: 'Research.', entries: [],
      commands: ['future command', 'browser goto', 'future command'],
    }]);
    const activation = activate(home);
    const writes = vi.mocked(renameSync).mock.calls.length;

    await send(activation, 'remove-command', { role: 'research', command: 'future command' }, capabilities, payloadFor(home));

    expect(readRolesFile(home, capabilities.originTab()!.root).roles[0].commands).toEqual(['browser goto']);
    expect(vi.mocked(renameSync).mock.calls.length - writes).toBe(1);
    expect(updated).toHaveLength(1);
  });

  it('refuses a command edit for a missing role through the existing refusal path', async () => {
    const { home, capabilities, updated } = fixture();
    const activation = activate(home);
    activation.command?.('', capabilities);
    const before = readFileSync(rolesPath(home), 'utf8');
    const writes = vi.mocked(renameSync).mock.calls.length;

    await expect(send(activation, 'add-command', { role: 'missing', command: 'future command' }, capabilities, payloadFor(home)))
      .rejects.toThrow('No role named "missing".');

    expect(readFileSync(rolesPath(home), 'utf8')).toBe(before);
    expect(vi.mocked(renameSync).mock.calls.length).toBe(writes);
    expect(updated).toEqual([]);
  });

  it('rejects the second rapid removal from one snapshot, refreshes state, and permits a fresh retry', async () => {
    const { activation, tab, home, capabilities, updated, stored } = entriesFixture(CHOICES);
    const writes = vi.mocked(renameSync).mock.calls.length;
    const results = await Promise.allSettled([
      send(activation, 'remove-entry', { role: 'research', index: 0, expected: CHOICES }, capabilities, tab),
      send(activation, 'remove-entry', { role: 'research', index: 1, expected: CHOICES }, capabilities, tab),
    ]);

    expect(results[0].status).toBe('fulfilled');
    expect(results[1]).toMatchObject({ status: 'rejected', reason: new TabPluginRejection(staleMessage) });
    expect(stored()).toEqual(CHOICES.slice(1));
    expect(vi.mocked(renameSync).mock.calls.length - writes).toBe(1);
    expect(updated).toHaveLength(2);
    expect((updated[1].value.payload as RolesPayload).roles[0].entries).toEqual(CHOICES.slice(1));
    const before = readFileSync(rolesPath(home), 'utf8');

    await expect(send(activation, 'remove-entry', { role: 'research', index: 1, expected: CHOICES }, capabilities, tab))
      .rejects.toThrow(staleMessage);
    expect(readFileSync(rolesPath(home), 'utf8')).toBe(before);
    await send(activation, 'remove-entry', { role: 'research', index: 0, expected: stored() }, capabilities, tab);
    expect(stored()).toEqual([CHOICES[2]]);
  });

  it('rejects an effort edit queued behind a reorder from the same displayed snapshot', async () => {
    const { activation, tab, capabilities, stored } = entriesFixture(CHOICES);
    const results = await Promise.allSettled([
      send(activation, 'move-entry', { role: 'research', from: 0, to: 2, expected: CHOICES }, capabilities, tab),
      send(activation, 'set-entry-effort', { role: 'research', index: 0, effort: 'max', expected: CHOICES }, capabilities, tab),
    ]);

    expect(results.map(({ status }) => status)).toEqual(['fulfilled', 'rejected']);
    expect(stored()).toEqual([CHOICES[1], CHOICES[2], CHOICES[0]]);
  });

  it('checks the full list when duplicate choices would make a row-only comparison ambiguous', async () => {
    const entries = [CHOICES[0], CHOICES[0], CHOICES[2]];
    const { activation, tab, capabilities, stored, home } = entriesFixture(entries);
    await send(activation, 'remove-entry', { role: 'research', index: 0, expected: entries }, capabilities, tab);
    const before = readFileSync(rolesPath(home), 'utf8');

    await expect(send(activation, 'remove-entry', { role: 'research', index: 1, expected: entries }, capabilities, tab))
      .rejects.toThrow(staleMessage);

    expect(stored()).toEqual([CHOICES[0], CHOICES[2]]);
    expect(readFileSync(rolesPath(home), 'utf8')).toBe(before);
  });

  it('rejects a stale edit when only the effort changed', async () => {
    const { activation, tab, capabilities, stored, home } = entriesFixture(CHOICES);
    await send(activation, 'set-entry-effort', { role: 'research', index: 0, effort: 'max', expected: CHOICES }, capabilities, tab);
    const before = readFileSync(rolesPath(home), 'utf8');

    await expect(send(activation, 'remove-entry', { role: 'research', index: 0, expected: CHOICES }, capabilities, tab))
      .rejects.toThrow(staleMessage);

    expect(stored()).toEqual([{ ...CHOICES[0], effort: 'max' }, ...CHOICES.slice(1)]);
    expect(readFileSync(rolesPath(home), 'utf8')).toBe(before);
  });

  it('keeps duplicate models with different efforts from being reordered by a stale move', async () => {
    const entries = [CHOICES[0], { ...CHOICES[0], effort: 'xhigh' }, CHOICES[2]];
    const { activation, tab, capabilities, stored, home } = entriesFixture(entries);
    await send(activation, 'move-entry', { role: 'research', from: 0, to: 1, expected: entries }, capabilities, tab);
    const before = readFileSync(rolesPath(home), 'utf8');

    await expect(send(activation, 'move-entry', { role: 'research', from: 1, to: 2, expected: entries }, capabilities, tab))
      .rejects.toThrow(staleMessage);

    expect(stored()).toEqual([entries[1], entries[0], entries[2]]);
    expect(readFileSync(rolesPath(home), 'utf8')).toBe(before);
  });

  it('checks shared snapshots inside the queue for two distinct callers', async () => {
    const { activation, tab, capabilities, stored, updated } = entriesFixture(CHOICES);
    const secondCaller = { ...capabilities };
    const results = await Promise.allSettled([
      send(activation, 'move-entry', { role: 'research', from: 0, to: 2, expected: CHOICES }, capabilities, tab),
      send(activation, 'move-entry', { role: 'research', from: 2, to: 0, expected: CHOICES }, secondCaller, tab),
    ]);

    expect(results.map(({ status }) => status)).toEqual(['fulfilled', 'rejected']);
    expect(stored()).toEqual([CHOICES[1], CHOICES[2], CHOICES[0]]);
    expect((updated.at(-1)!.value.payload as RolesPayload).roles[0].entries).toEqual(stored());
  });

  it('adds __proto__ as a stored and published role', async () => {
    const { home, capabilities, updated } = fixture();
    const activation = activate(home);
    await send(activation, 'add-role', { name: '__proto__' }, capabilities, payloadFor(home));

    const read = readRolesFile(home, capabilities.originTab()!.root);
    expect(read.roles.at(-1)).toEqual({ name: '__proto__', description: '', entries: [], commands: [] });
    expect(Object.hasOwn(JSON.parse(readFileSync(rolesPath(home), 'utf8')) as object, '__proto__')).toBe(true);
    expect((updated.at(-1)!.value.payload as RolesPayload).roles).toEqual(read.roles);
  });

  it('renames a populated role to __proto__ without losing its description or duplicate entries', async () => {
    const { home, capabilities, updated } = fixture();
    const activation = activate(home);
    const tab = payloadFor(home);
    await send(activation, 'describe-role', { name: 'research', description: 'Keep this.', expected: DEFAULT_ROLES[1].description }, capabilities, tab);
    const entry = { harness: 'codex', model: 'same', effort: 'xhigh' };
    await send(activation, 'add-entry', { role: 'research', entry }, capabilities, tab);
    await send(activation, 'add-entry', { role: 'research', entry }, capabilities, tab);
    await send(activation, 'add-command', { role: 'research', command: 'custom command' }, capabilities, tab);
    await send(activation, 'rename-role', { name: 'research', next: '__proto__' }, capabilities, tab);

    const read = readRolesFile(home, capabilities.originTab()!.root);
    expect(read.roles[1]).toEqual({
      name: '__proto__', description: 'Keep this.', entries: [entry, entry], commands: ['roles list', 'custom command'],
    });
    expect((updated.at(-1)!.value.payload as RolesPayload).roles).toEqual(read.roles);
  });

  it('edits a hand-written __proto__ role and preserves its entries', async () => {
    const { home, capabilities, updated } = fixture();
    mkdirSync(path.dirname(rolesPath(home)), { recursive: true });
    writeFileSync(rolesPath(home), '{"__proto__":{"description":"Hand written","entries":[{"harness":"codex","model":"same"},{"harness":"codex","model":"same"}]}}');
    const activation = activate(home);

    await send(activation, 'describe-role', { name: '__proto__', description: 'Edited', expected: 'Hand written' }, capabilities, payloadFor(home));

    const read = readRolesFile(home, capabilities.originTab()!.root);
    expect(read.roles).toEqual([{
      name: '__proto__', description: 'Edited', entries: [{ harness: 'codex', model: 'same' }, { harness: 'codex', model: 'same' }], commands: [],
    }]);
    expect((updated.at(-1)!.value.payload as RolesPayload).roles).toEqual(read.roles);
  });

  it('adds, renames, and moves numeric roles in the requested order', async () => {
    const { home, capabilities, updated } = fixture();
    const activation = activate(home);
    const tab = payloadFor(home);
    const assertOrder = (expected: string[]) => {
      const text = readFileSync(rolesPath(home), 'utf8');
      const positions = expected.map((name) => text.indexOf(`${JSON.stringify(name)}:`));
      expect(positions.every((position) => position >= 0)).toBe(true);
      expect(positions).toEqual(positions.toSorted((left, right) => left - right));
      expect(readRolesFile(home, capabilities.originTab()!.root).roles.map(({ name }) => name)).toEqual(expected);
      expect((updated.at(-1)!.value.payload as RolesPayload).roles.map(({ name }) => name)).toEqual(expected);
    };
    const defaults = DEFAULT_ROLES.map(({ name }) => name);

    await send(activation, 'add-role', { name: '10' }, capabilities, tab);
    assertOrder([...defaults, '10']);
    await send(activation, 'add-role', { name: '2' }, capabilities, tab);
    assertOrder([...defaults, '10', '2']);
    await send(activation, 'rename-role', { name: 'planning', next: '1' }, capabilities, tab);
    assertOrder(['1', ...defaults.slice(1), '10', '2']);
    expect(readRolesFile(home, capabilities.originTab()!.root).roles[0]).toEqual({ ...DEFAULT_ROLES[0], name: '1' });
    await send(activation, 'move-role', { name: '10', to: 0 }, capabilities, tab);
    assertOrder(['10', '1', ...defaults.slice(1), '2']);
  });

  it('rejects a failed replacement without publishing or damaging the original roles', async () => {
    const { home, capabilities, updated } = fixture();
    const activation = activate(home);
    activation.command?.('', capabilities);
    const before = readFileSync(rolesPath(home), 'utf8');
    vi.mocked(renameSync).mockImplementationOnce(() => { throw new Error('Replacement refused'); });

    await expect(send(activation, 'add-role', { name: 'review' }, capabilities, payloadFor(home)))
      .rejects.toThrow(`Could not write roles.json at ${rolesPath(home)}.`);

    expect(updated).toEqual([]);
    expect(readFileSync(rolesPath(home), 'utf8')).toBe(before);
    expect(readdirSync(path.dirname(rolesPath(home)))).toEqual(['roles.json']);
    expect(readRolesFile(home, capabilities.originTab()!.root).roles).toEqual(DEFAULT_ROLES);
  });

  it('adds, describes, and deletes a role, writing the file each time', async () => {
    const { home, capabilities, updated } = fixture();
    const activation = activate(home);
    const tab = payloadFor(home);

    await send(activation, 'add-role', { name: 'review' }, capabilities, tab);
    await send(activation, 'describe-role', { name: 'review', description: 'Second pair of eyes.', expected: '' }, capabilities, tab);
    await send(activation, 'delete-role', { name: 'review' }, capabilities, tab);

    expect(roleNames(home)).toEqual(DEFAULT_ROLES.map((role) => role.name));
    expect(updated).toHaveLength(3);
  });

it('adds an entry, sets and clears its effort, then moves and removes it', async () => {
    const { home, capabilities } = fixture();
    const activation = activate(home);
    const tab = payloadFor(home);
    // `research` is one of the defaults with no entries yet, so the list under test holds only what
    // this test puts in it.
    const entryModels = () => {
      const file = JSON.parse(readFileSync(rolesPath(home), 'utf8')) as Record<string, { entries: Array<{ model: string }> }>;
      return file['research'].entries.map((entry) => entry.model);
    };
    const expected = () => readRolesFile(home, capabilities.originTab()!.root).roles
      .find((role) => role.name === 'research')!.entries;

    await send(activation, 'add-entry', { role: 'research', entry: { harness: 'codex', model: 'gpt-6-sol' } }, capabilities, tab);
    await send(activation, 'add-entry', { role: 'research', entry: { harness: 'codex', model: 'second' } }, capabilities, tab);
    expect(entryModels()).toEqual(['gpt-6-sol', 'second']);

    await send(activation, 'set-entry-effort', { role: 'research', index: 1, effort: 'xhigh', expected: expected() }, capabilities, tab);
    let file = JSON.parse(readFileSync(rolesPath(home), 'utf8')) as Record<string, { entries: Array<{ effort?: string }> }>;
    expect(file['research'].entries[1].effort).toBe('xhigh');

    await send(activation, 'set-entry-effort', { role: 'research', index: 1, effort: null, expected: expected() }, capabilities, tab);
    file = JSON.parse(readFileSync(rolesPath(home), 'utf8')) as Record<string, { entries: Array<{ effort?: string }> }>;
    expect(file['research'].entries[1].effort).toBeUndefined();

    await send(activation, 'move-entry', { role: 'research', from: 1, to: 0, expected: expected() }, capabilities, tab);
    expect(entryModels()).toEqual(['second', 'gpt-6-sol']);

    await send(activation, 'remove-entry', { role: 'research', index: 1, expected: expected() }, capabilities, tab);
    expect(entryModels()).toEqual(['second']);
  });

  it('stores the effort an entry was added with, and no effort key for one added at the default', async () => {
    const { home, capabilities } = fixture();
    const activation = activate(home);
    const tab = payloadFor(home);
    const stored = (): WrittenFile => JSON.parse(readFileSync(rolesPath(home), 'utf8')) as WrittenFile;

    await send(activation, 'add-entry', { role: 'research', entry: { harness: 'codex', model: 'gpt-6-sol', effort: 'xhigh' } }, capabilities, tab);
    await send(activation, 'add-entry', { role: 'research', entry: { harness: 'codex', model: 'gpt-6-luna' } }, capabilities, tab);

    expect(stored()['research'].entries).toStrictEqual([
      { harness: 'codex', model: 'gpt-6-sol', effort: 'xhigh' },
      { harness: 'codex', model: 'gpt-6-luna' },
    ]);
  });

  it('moves a role to a position and renames it in place', async () => {
    const { home, capabilities } = fixture();
    const activation = activate(home);
    const tab = payloadFor(home);

    await send(activation, 'move-role', { name: 'planning', to: 2 }, capabilities, tab);
    expect(roleNames(home).slice(0, 3)).toEqual(['research', 'code review', 'planning']);

    await send(activation, 'rename-role', { name: 'code review', next: 'review' }, capabilities, tab);
    const names = roleNames(home);
    expect(names[1]).toBe('review');
    expect(names).toHaveLength(DEFAULT_ROLES.length);
  });

  it('refuses a duplicate role name case-insensitively and writes nothing', async () => {
    const { home, capabilities } = fixture();
    const activation = activate(home);
    // The command creates the default file first, so the duplicate is refused against a file that
    // already holds a `planning` role.
    activation.command?.('', capabilities);
    const before = readFileSync(rolesPath(home), 'utf8');

    await expect(send(activation, 'add-role', { name: 'PLANNING' }, capabilities, payloadFor(home)))
      .rejects.toThrow('A role named "PLANNING" already exists.');

    expect(readFileSync(rolesPath(home), 'utf8')).toBe(before);
  });

  it('refuses a rename that would collide, and refuses an edit on a role that is not there', async () => {
    const { home, capabilities } = fixture();
    const activation = activate(home);
    const tab = payloadFor(home);

    await expect(send(activation, 'rename-role', { name: 'research', next: 'PLANNING' }, capabilities, tab))
      .rejects.toThrow('A role named "PLANNING" already exists.');
    await expect(send(activation, 'delete-role', { name: 'nothing' }, capabilities, tab))
      .rejects.toThrow('No role named "nothing".');
  });

  it('refuses a description written against text the file no longer holds, and writes nothing', async () => {
    const { home, capabilities } = fixture();
    const activation = activate(home);
    await send(activation, 'add-role', { name: 'review' }, capabilities, payloadFor(home));
    const before = readFileSync(rolesPath(home), 'utf8');

    await expect(send(activation, 'describe-role', { name: 'review', description: 'Second pair of eyes.', expected: 'Another client got here first.' }, capabilities, payloadFor(home)))
      .rejects.toThrow('The description of role "review" changed elsewhere — nothing was written.');

    expect(readFileSync(rolesPath(home), 'utf8')).toBe(before);
  });

  it('writes a description written against the text the file still holds, leaving the rest alone', async () => {
    const { home, capabilities } = fixture();
    const activation = activate(home);
    await send(activation, 'add-role', { name: 'review' }, capabilities, payloadFor(home));
    await send(activation, 'add-entry', { role: 'review', entry: { harness: 'codex', model: 'gpt-6-sol' } }, capabilities, payloadFor(home));
    await send(activation, 'add-command', { role: 'review', command: 'future command' }, capabilities, payloadFor(home));

    await send(activation, 'describe-role', { name: 'review', description: 'Second pair of eyes.', expected: '' }, capabilities, payloadFor(home));

    const file = JSON.parse(readFileSync(rolesPath(home), 'utf8')) as WrittenFile;
    expect(file['review'].description).toBe('Second pair of eyes.');
    expect(file['review'].entries.map((entry) => entry.model)).toEqual(['gpt-6-sol']);
    expect(file['review'].commands).toEqual(['future command']);
    expect(roleNames(home)).toContain('planning');
  });

  it('refuses every edit while the file in effect is unusable, leaving the broken file alone', async () => {
    const { home, capabilities } = fixture();
    mkdirSync(path.dirname(rolesPath(home)), { recursive: true });
    writeFileSync(rolesPath(home), '{ broken');
    const activation = activate(home);

    await expect(send(activation, 'add-role', { name: 'review' }, capabilities, payloadFor(home)))
      .rejects.toThrow(`roles.json at ${rolesPath(home)} is unusable — fix the file before editing roles.`);

    expect(readFileSync(rolesPath(home), 'utf8')).toBe('{ broken');
  });

  it('refuses an edit while the file in effect is only partly damaged, leaving it untouched', async () => {
    const { home, capabilities } = fixture();
    mkdirSync(path.dirname(rolesPath(home)), { recursive: true });
    const damaged = JSON.stringify({
      review: { description: 'Second pair of eyes.', entries: [] },
      broken: { description: 'No entries list.' },
    }, undefined, 2);
    writeFileSync(rolesPath(home), damaged);
    const activation = activate(home);

    await expect(send(activation, 'describe-role', { name: 'review', description: 'Changed.', expected: 'Second pair of eyes.' }, capabilities, payloadFor(home)))
      .rejects.toThrow(`roles.json at ${rolesPath(home)} is unusable — fix the file before editing roles.`);

    expect(readFileSync(rolesPath(home), 'utf8')).toBe(damaged);
  });

  it('warns about malformed command grants and refuses edits until the file is fixed', async () => {
    const { home, capabilities, opened, updated } = fixture();
    const damaged = JSON.stringify({
      review: { description: 'Good role.', entries: [], commands: [] },
      broken: { description: 'Bad command grants.', entries: [], commands: 7 },
    }, undefined, 2);
    mkdirSync(path.dirname(rolesPath(home)), { recursive: true });
    writeFileSync(rolesPath(home), damaged);
    const activation = activate(home);

    activation.command?.('', capabilities);
    const payload = opened.at(-1)!.value.payload as RolesPayload;
    expect(payload.problem).toBe(
      `roles.json dropped 1 malformed role or entry at ${rolesPath(home)} — showing the rest of this file.`,
    );
    await expect(send(activation, 'add-command', { role: 'review', command: 'browser goto' }, capabilities, payload))
      .rejects.toThrow(`roles.json at ${rolesPath(home)} is unusable — fix the file before editing roles.`);

    expect(readFileSync(rolesPath(home), 'utf8')).toBe(damaged);
    expect(updated).toEqual([]);
  });

  it('edits the home file when the broken file in effect was the project one', async () => {
    const { home, capabilities } = fixture();
    const projectPath = path.join(capabilities.originTab()!.root, '.janissary', 'roles.json');
    mkdirSync(path.dirname(projectPath), { recursive: true });
    writeFileSync(projectPath, '{ broken');
    writeRolesFile(rolesPath(home), [{ name: 'research', description: 'Research.', entries: [], commands: [] }]);
    const activation = activate(home);

    await send(activation, 'rename-role', { name: 'research', next: 'r2' }, capabilities, payloadFor(home));

    expect(roleNames(home)).toEqual(['r2']);
    expect(readFileSync(projectPath, 'utf8')).toBe('{ broken');
  });

  it('refuses an edit when the home file that took over is itself partly damaged', async () => {
    const { home, capabilities } = fixture();
    const projectPath = path.join(capabilities.originTab()!.root, '.janissary', 'roles.json');
    mkdirSync(path.dirname(projectPath), { recursive: true });
    writeFileSync(projectPath, '{ broken');
    const damaged = JSON.stringify({
      review: { description: 'Second pair of eyes.', entries: [] },
      broken: { description: 'No entries list.' },
    }, undefined, 2);
    mkdirSync(path.dirname(rolesPath(home)), { recursive: true });
    writeFileSync(rolesPath(home), damaged);
    const activation = activate(home);

    await expect(send(activation, 'describe-role', { name: 'review', description: 'Changed.', expected: 'Second pair of eyes.' }, capabilities, payloadFor(home)))
      .rejects.toThrow(`roles.json at ${rolesPath(home)} is unusable — fix the file before editing roles.`);

    expect(readFileSync(rolesPath(home), 'utf8')).toBe(damaged);
    expect(readFileSync(projectPath, 'utf8')).toBe('{ broken');
  });

  it('refuses a malformed intent payload before it reaches the file', () => {
    const { home, capabilities } = fixture();
    const activation = activate(home);

    expect(() => send(activation, 'add-role', { name: '' }, capabilities, payloadFor(home)))
      .toThrow('invalid add-role payload');
    expect(() => send(activation, 'describe-role', { name: 'review', description: 'x' }, capabilities, payloadFor(home)))
      .toThrow('invalid describe-role payload');
    expect(() => send(activation, 'add-command', { role: 'review' }, capabilities, payloadFor(home)))
      .toThrow('invalid add-command payload');
    expect(() => send(activation, 'nope', {}, capabilities, payloadFor(home)))
      .toThrow('unknown roles intent "nope"');
  });

  it('serializes two rapid edits so the second reads the first', async () => {
    const { home, capabilities } = fixture();
    const activation = activate(home);
    const tab = payloadFor(home);

    await Promise.all([
      send(activation, 'add-role', { name: 'review' }, capabilities, tab),
      send(activation, 'add-role', { name: 'docs' }, capabilities, tab),
    ]);

    expect(roleNames(home)).toEqual([...DEFAULT_ROLES.map(({ name }) => name), 'review', 'docs']);
  });

  it('republishes a payload the tab can use after every successful edit', async () => {
    const { home, capabilities, updated } = fixture();
    const activation = activate(home);

    await send(activation, 'add-role', { name: 'review' }, capabilities, payloadFor(home));

    expect(updated).toHaveLength(1);
    const payload = updated[0].value.payload as RolesPayload;
    expect(isRolesPayload(payload)).toBe(true);
    expect(payload.roles.map((role) => role.name)).toContain('review');
  });
});
