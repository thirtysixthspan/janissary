import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as FileSystem from 'node:fs';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DEFAULT_ROLES } from './default-roles.js';
import { readRolesFile, writeRolesFile } from './roles-file.js';
import { NATIVE_ACP_COMMANDS } from './shared.js';
import type { Role } from './shared.js';

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof FileSystem>();
  return { ...actual, writeFileSync: vi.fn(actual.writeFileSync), renameSync: vi.fn(actual.renameSync) };
});

const roots: string[] = [];

afterEach(() => {
  vi.mocked(writeFileSync).mockClear();
  vi.mocked(renameSync).mockClear();
  for (const root of roots) rmSync(root, { recursive: true, force: true });
  roots.length = 0;
});

function directories(): { home: string; root: string } {
  const base = mkdtempSync(path.join(tmpdir(), 'janus-roles-file-'));
  roots.push(base);
  const home = path.join(base, 'home');
  const root = path.join(base, 'project');
  mkdirSync(home, { recursive: true });
  mkdirSync(root, { recursive: true });
  return { home, root };
}

const homeFile = (home: string) => path.join(home, '.janissary', 'roles.json');
const projectFile = (root: string) => path.join(root, '.janissary', 'roles.json');

function writeJson(filePath: string, value: unknown): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, typeof value === 'string' ? value : JSON.stringify(value, undefined, 2));
}

function readJson(filePath: string): Record<string, { description: string; entries: unknown[]; commands: string[] }> {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

const A_ROLE: Role = { name: 'review', description: 'Second pair of eyes.', entries: [], commands: [] };

describe('reading the roles in effect', () => {
  it('creates the home file with the default roles when neither file exists', () => {
    const { home, root } = directories();
    const read = readRolesFile(home, root);

    expect(read.source).toBe('home');
    expect(read.path).toBe(homeFile(home));
    expect(read.problem).toBeUndefined();
    expect(read.roles).toEqual(DEFAULT_ROLES);
    expect(readJson(homeFile(home))['planning'].entries).toHaveLength(2);
    expect(Object.keys(readJson(homeFile(home)))).toEqual(DEFAULT_ROLES.map((role) => role.name));
  });

  it('creates eight default roles with the exact ask, tell, and user-interface entries and grants', () => {
    const { home, root } = directories();
    readRolesFile(home, root);

    const file = readJson(homeFile(home));
    expect(Object.keys(file)).toEqual([
      'planning', 'research', 'code review', 'implementation', 'documentation', 'ask', 'tell', 'user-interface',
    ]);
    expect(file['ask']).toEqual({
      description: 'When you ask a question via ACP.',
      entries: [
        { harness: 'opencode', model: 'opencode-go/deepseek-v4.1-flash', effort: 'medium' },
        { harness: 'claude', model: 'claude-haiku-4-5', effort: 'high' },
        { harness: 'codex', model: 'gpt-6-luna', effort: 'high' },
      ],
      commands: [
        'db sqlite list', 'db sqlite query', 'browser goto', 'browser content',
        'question ask', 'question approve', 'question choose', 'question pick', 'question batch', 'file read', 'file glob', 'file grep',
        'file list', 'file stat', 'file exists', 'file head', 'file tail',
        'web search', 'web fetch',
        'roles list', 'memory search', 'memory get', 'memory list', 'notify',
      ],
    });
    expect(file['tell']).toEqual({
      description: 'When you tell a model to carry out a task via ACP.',
      entries: file['ask'].entries,
      commands: [
        'db sqlite create', 'db sqlite delete', 'db sqlite query', 'db sqlite list',
        'browser goto', 'browser content', 'browser eval', 'question ask', 'question approve', 'question choose', 'question pick', 'question batch', 'file read',
        'file glob', 'file grep', 'file write', 'file edit', 'file patch',
        'file list', 'file stat', 'file exists', 'file head', 'file tail',
        'web search', 'web fetch', 'tts text', 'tts file',
        'roles list', 'subagent', 'memory record', 'memory search', 'memory get', 'memory update', 'memory remove', 'memory list', 'notify',
      ],
    });
    expect(file['user-interface']).toEqual({
      description: 'When you ask a model to arrange the user interface via ACP.',
      entries: file['ask'].entries,
      commands: ['tab'],
    });
    expect(file['ask'].commands).toHaveLength(24);
    expect(file['tell'].commands).toHaveLength(36);
    expect(file['tell'].commands).toEqual(NATIVE_ACP_COMMANDS.filter((command) => command !== 'tab' && command !== 'memory export'));
    expect(file['tell'].commands).not.toContain('tab');
    expect(file['tell'].commands).not.toContain('memory export');
    expect(file['ask'].commands).not.toContain('memory export');
    expect(file['ask'].commands).not.toContain('tts text');
    expect(file['ask'].commands).not.toContain('tts file');
    expect(file['tell'].commands.filter((command) => command === 'subagent')).toHaveLength(1);
    expect(file['tell'].commands.at(-1)).toBe('notify');
    expect(NATIVE_ACP_COMMANDS).toHaveLength(38);
    expect(NATIVE_ACP_COMMANDS).toContain('memory export');
    expect(NATIVE_ACP_COMMANDS).toContain('question batch');
    expect(file['ask'].commands).toContain('question batch');
    expect(file['tell'].commands).toContain('question batch');
    const newNames = ['file list', 'file stat', 'file exists', 'file head', 'file tail'];
    for (const name of newNames) {
      expect(file['ask'].commands).toContain(name);
      expect(file['tell'].commands).toContain(name);
    }
    expect(DEFAULT_ROLES.slice(0, 2).map((role) => role.commands)).toEqual([['roles list'], ['roles list']]);
    expect(DEFAULT_ROLES.slice(2, 5).every((role) => role.commands.length === 0)).toBe(true);
  });

  it('answers the default roles without writing a file when asked not to create one', () => {
    const { home, root } = directories();
    const read = readRolesFile(home, root, { create: false });

    expect(read.source).toBe('default');
    expect(read.problem).toBeUndefined();
    expect(read.roles).toEqual(DEFAULT_ROLES);
    expect(read.roles.find((role) => role.name === 'ask')?.commands).toHaveLength(24);
    const tell = read.roles.find((role) => role.name === 'tell')?.commands;
    expect(tell).toHaveLength(36);
    expect(tell).toContain('subagent');
    expect(tell).toContain('notify');
    expect(existsSync(homeFile(home))).toBe(false);
    expect(existsSync(projectFile(root))).toBe(false);
    expect(vi.mocked(writeFileSync)).not.toHaveBeenCalled();
    expect(vi.mocked(renameSync)).not.toHaveBeenCalled();
  });

  it('leaves an existing ask and tell role without file read untouched on disk', () => {
    const { home, root } = directories();
    writeJson(homeFile(home), {
      ask: { description: 'Questions.', entries: [], commands: ['question ask'] },
      tell: { description: 'Tasks.', entries: [], commands: ['browser goto', 'question approve'] },
    });
    const before = readFileSync(homeFile(home), 'utf8');

    const read = readRolesFile(home, root);

    expect(read.roles.map((role) => role.commands)).toEqual([['question ask'], ['browser goto', 'question approve']]);
    expect(readFileSync(homeFile(home), 'utf8')).toBe(before);
  });

  it('leaves a saved ask and tell role without file glob untouched on disk', () => {
    const { home, root } = directories();
    const ask = [
      'db sqlite list', 'db sqlite query', 'browser goto', 'browser content',
      'question ask', 'question approve', 'file read',
    ];
    const tell = [
      'db sqlite create', 'db sqlite delete', 'db sqlite query', 'db sqlite list',
      'browser goto', 'browser content', 'browser eval', 'question ask', 'question approve', 'file read',
      'file write', 'file edit',
    ];
    writeJson(homeFile(home), {
      ask: { description: 'Questions.', entries: [], commands: ask },
      tell: { description: 'Tasks.', entries: [], commands: tell },
    });
    const before = readFileSync(homeFile(home), 'utf8');

    const read = readRolesFile(home, root);

    expect(read.roles.map((role) => role.commands)).toEqual([ask, tell]);
    expect(readFileSync(homeFile(home), 'utf8')).toBe(before);
  });

  it('leaves a saved ask and tell role with older default grants untouched on disk', () => {
    const { home, root } = directories();
    const ask = [
      'db sqlite list', 'db sqlite query', 'browser goto', 'browser content',
      'question ask', 'question approve', 'file read', 'file glob',
    ];
    const tell = [
      'db sqlite create', 'db sqlite delete', 'db sqlite query', 'db sqlite list',
      'browser goto', 'browser content', 'browser eval', 'question ask', 'question approve', 'file read',
      'file glob', 'file write', 'file edit',
    ];
    writeJson(homeFile(home), {
      ask: { description: 'Questions.', entries: [], commands: ask },
      tell: { description: 'Tasks.', entries: [], commands: tell },
    });
    const before = readFileSync(homeFile(home), 'utf8');

    const read = readRolesFile(home, root);

    expect(read.roles.map((role) => role.commands)).toEqual([ask, tell]);
    expect(read.roles[0]?.commands).not.toContain('file grep');
    expect(read.roles[1]?.commands).not.toContain('file grep');
    expect(read.roles[0]?.commands).not.toContain('web search');
    expect(read.roles[1]?.commands).not.toContain('web search');
    expect(read.roles[0]?.commands).not.toContain('web fetch');
    expect(read.roles[1]?.commands).not.toContain('web fetch');
    expect(read.roles[0]?.commands).not.toContain('tts text');
    expect(read.roles[1]?.commands).not.toContain('tts text');
    expect(readFileSync(homeFile(home), 'utf8')).toBe(before);
  });

  it('leaves a saved ask and tell role without file patch untouched on disk', () => {
    const { home, root } = directories();
    const ask = [
      'db sqlite list', 'db sqlite query', 'browser goto', 'browser content',
      'question ask', 'question approve', 'file read', 'file glob', 'file grep',
    ];
    const tell = [
      'db sqlite create', 'db sqlite delete', 'db sqlite query', 'db sqlite list',
      'browser goto', 'browser content', 'browser eval', 'question ask', 'question approve', 'file read',
      'file glob', 'file grep', 'file write', 'file edit',
    ];
    writeJson(homeFile(home), {
      ask: { description: 'Questions.', entries: [], commands: ask },
      tell: { description: 'Tasks.', entries: [], commands: tell },
    });
    const before = readFileSync(homeFile(home), 'utf8');

    const read = readRolesFile(home, root);

    expect(read.roles.map((role) => role.commands)).toEqual([ask, tell]);
    expect(read.roles[1]?.commands).not.toContain('file patch');
    expect(readFileSync(homeFile(home), 'utf8')).toBe(before);
  });

  it('keeps a saved tell role without file write or file edit as it is on disk', () => {
    const { home, root } = directories();
    const saved = [
      'db sqlite create', 'db sqlite delete', 'db sqlite query', 'db sqlite list',
      'browser goto', 'browser content', 'browser eval', 'question ask', 'question approve', 'file read',
    ];
    writeJson(homeFile(home), { tell: { description: 'Tasks.', entries: [], commands: saved } });
    const before = readFileSync(homeFile(home), 'utf8');

    const read = readRolesFile(home, root);

    expect(read.roles[0]?.commands).toEqual(saved);
    expect(readFileSync(homeFile(home), 'utf8')).toBe(before);
  });

  it('keeps a saved home tell that omits subagent with its exact grants and bytes', () => {
    const { home, root } = directories();
    const saved = [
      'db sqlite create', 'db sqlite delete', 'db sqlite query', 'db sqlite list',
      'browser goto', 'browser content', 'browser eval', 'question approve', 'file read',
      'file glob', 'file grep', 'file write', 'file edit',
    ];
    writeJson(homeFile(home), { tell: { description: 'Tasks.', entries: [], commands: saved } });
    const before = readFileSync(homeFile(home), 'utf8');
    vi.mocked(writeFileSync).mockClear();
    vi.mocked(renameSync).mockClear();

    const read = readRolesFile(home, root);

    expect(read.roles[0]?.commands).toEqual(saved);
    expect(read.roles[0]?.commands).not.toContain('subagent');
    expect(readFileSync(homeFile(home), 'utf8')).toBe(before);
    expect(vi.mocked(writeFileSync)).not.toHaveBeenCalled();
    expect(vi.mocked(renameSync)).not.toHaveBeenCalled();
  });

  it('prefers a saved project tell without subagent over a home tell that grants it', () => {
    const { home, root } = directories();
    const homeTell = [
      'db sqlite create', 'db sqlite delete', 'db sqlite query', 'db sqlite list',
      'browser goto', 'browser content', 'browser eval', 'question ask', 'question approve', 'file read',
      'file glob', 'file grep', 'file write', 'file edit', 'subagent',
    ];
    const projectTell = [
      'db sqlite create', 'db sqlite delete', 'db sqlite query', 'db sqlite list',
      'browser goto', 'browser content', 'browser eval', 'question ask', 'question approve', 'file read',
      'file glob', 'file grep', 'file write', 'file edit',
    ];
    writeJson(homeFile(home), { tell: { description: 'Home tasks.', entries: [], commands: homeTell } });
    writeJson(projectFile(root), { tell: { description: 'Project tasks.', entries: [], commands: projectTell } });
    const homeBefore = readFileSync(homeFile(home), 'utf8');
    const projectBefore = readFileSync(projectFile(root), 'utf8');
    vi.mocked(writeFileSync).mockClear();
    vi.mocked(renameSync).mockClear();

    const read = readRolesFile(home, root);

    expect(read.source).toBe('project');
    expect(read.roles[0]?.commands).toEqual(projectTell);
    expect(read.roles[0]?.commands).not.toContain('subagent');
    expect(readFileSync(homeFile(home), 'utf8')).toBe(homeBefore);
    expect(readFileSync(projectFile(root), 'utf8')).toBe(projectBefore);
    expect(vi.mocked(writeFileSync)).not.toHaveBeenCalled();
    expect(vi.mocked(renameSync)).not.toHaveBeenCalled();
  });

  it('preserves a saved tell that grants subagent with its order, duplicates and unknown strings', () => {
    const { home, root } = directories();
    const saved = ['subagent', 'future command', 'file read', 'subagent', 'db sqlite query'];
    writeJson(homeFile(home), { tell: { description: 'Tasks.', entries: [], commands: saved } });
    const before = readFileSync(homeFile(home), 'utf8');
    vi.mocked(writeFileSync).mockClear();
    vi.mocked(renameSync).mockClear();

    const read = readRolesFile(home, root);

    expect(read.roles[0]?.commands).toEqual(saved);
    expect(readFileSync(homeFile(home), 'utf8')).toBe(before);
    expect(vi.mocked(writeFileSync)).not.toHaveBeenCalled();
    expect(vi.mocked(renameSync)).not.toHaveBeenCalled();
  });

  it('keeps file write on a saved ask role', () => {
    const { home, root } = directories();
    writeJson(homeFile(home), { ask: { description: 'Questions.', entries: [], commands: ['file write'] } });

    expect(readRolesFile(home, root).roles[0]?.commands).toEqual(['file write']);
  });

  it('reads the home file when it is the only one', () => {
    const { home, root } = directories();
    writeJson(homeFile(home), { review: { description: 'Second pair of eyes.', entries: [] } });

    const read = readRolesFile(home, root);

    expect(read.source).toBe('home');
    expect(read.roles).toEqual([A_ROLE]);
  });

  it('replaces the home roles entirely with the project file, including an empty one', () => {
    const { home, root } = directories();
    writeJson(homeFile(home), { review: { description: 'Second pair of eyes.', entries: [] } });
    writeJson(projectFile(root), { planning: { description: 'Plans.', entries: [] } });

    const replaced = readRolesFile(home, root);
    expect(replaced.source).toBe('project');
    expect(replaced.roles.map((role) => role.name)).toEqual(['planning']);

    writeJson(projectFile(root), {});
    const emptied = readRolesFile(home, root);
    expect(emptied.source).toBe('project');
    expect(emptied.roles).toEqual([]);
    expect(emptied.problem).toBeUndefined();
  });

  it('keeps a saved project file in effect and preserves both files byte for byte', () => {
    const { home, root } = directories();
    const homeAsk = [
      'db sqlite list', 'db sqlite query', 'browser goto', 'browser content',
      'question ask', 'question approve', 'file read', 'file glob', 'file grep',
    ];
    const projectTell = [
      'db sqlite create', 'db sqlite delete', 'db sqlite query', 'db sqlite list',
      'browser goto', 'browser content', 'browser eval', 'question ask', 'question approve', 'file read',
      'file glob', 'file grep', 'file write', 'file edit',
    ];
    writeJson(homeFile(home), {
      ask: { description: 'Home questions.', entries: [], commands: homeAsk },
    });
    writeJson(projectFile(root), {
      ask: { description: 'Project questions.', entries: [], commands: ['question ask'] },
      tell: { description: 'Project tasks.', entries: [], commands: projectTell },
    });
    const homeBefore = readFileSync(homeFile(home), 'utf8');
    const projectBefore = readFileSync(projectFile(root), 'utf8');

    const read = readRolesFile(home, root);

    expect(read.source).toBe('project');
    expect(read.path).toBe(projectFile(root));
    expect(read.roles.map((role) => role.commands)).toEqual([['question ask'], projectTell]);
    expect(readFileSync(homeFile(home), 'utf8')).toBe(homeBefore);
    expect(readFileSync(projectFile(root), 'utf8')).toBe(projectBefore);
  });

  it('keeps the roles that decode and reports the ones that do not', () => {
    const { home, root } = directories();
    writeJson(homeFile(home), {
      review: { description: 'Second pair of eyes.', entries: [{ harness: 'codex', model: 'gpt-6-sol' }, { effort: 'xhigh' }] },
      broken: { description: 'No entries list.' },
      'bad-command-list': { description: 'Invalid command list.', entries: [], commands: 'browser goto' },
      'bad-command-item': { description: 'Invalid command item.', entries: [], commands: ['browser goto', 7] },
    });

    const read = readRolesFile(home, root);

    expect(read.roles).toEqual([{ ...A_ROLE, entries: [{ harness: 'codex', model: 'gpt-6-sol' }] }]);
    expect(read.problem).toBe(
      `roles.json dropped 4 malformed roles or entries at ${homeFile(home)} — showing the rest of this file.`,
    );
    expect(read.unusablePath).toBe(homeFile(home));
  });

  it('falls back along the chain and names the file that broke', () => {
    const { home, root } = directories();
    writeJson(homeFile(home), { review: { description: 'Second pair of eyes.', entries: [] } });
    mkdirSync(path.dirname(projectFile(root)), { recursive: true });
    writeFileSync(projectFile(root), '{ broken', 'utf8');

    const fromHome = readRolesFile(home, root);
    expect(fromHome.source).toBe('home');
    expect(fromHome.problem).toBe(`roles.json is not valid JSON at ${projectFile(root)} — showing the home roles file.`);
    expect(fromHome.roles).toEqual([A_ROLE]);

    writeFileSync(projectFile(root), '{ broken too', 'utf8');
    writeFileSync(homeFile(home), '{ broken', 'utf8');
    const defaults = readRolesFile(home, root);
    expect(defaults.source).toBe('default');
    expect(defaults.roles).toEqual(DEFAULT_ROLES);
    expect(defaults.roles.find((role) => role.name === 'tell')?.commands).toContain('subagent');
    expect(defaults.path).toBe(homeFile(home));
    expect(readFileSync(projectFile(root), 'utf8')).toBe('{ broken too');
    expect(readFileSync(homeFile(home), 'utf8')).toBe('{ broken');
    expect(defaults.unusablePath).toBe(defaults.path);
    expect(defaults.problem).toBe(
      `roles.json is not valid JSON at ${projectFile(root)} — showing default roles.`,
    );
  });

  it('leaves the file that took over editable, naming only the damaged file unusable', () => {
    const { home, root } = directories();
    writeJson(homeFile(home), { review: { description: 'Second pair of eyes.', entries: [] } });
    mkdirSync(path.dirname(projectFile(root)), { recursive: true });
    writeFileSync(projectFile(root), '{ broken', 'utf8');

    const fromHome = readRolesFile(home, root);
    expect(fromHome.source).toBe('home');
    expect(fromHome.path).toBe(homeFile(home));
    expect(fromHome.unusablePath).toBeUndefined();

    const partlyDamaged = JSON.stringify({
      review: { description: 'Second pair of eyes.', entries: [] },
      broken: { description: 'No entries list.' },
    }, undefined, 2);
    writeFileSync(homeFile(home), partlyDamaged, 'utf8');
    const damagedFallback = readRolesFile(home, root);
    expect(damagedFallback.source).toBe('home');
    expect(damagedFallback.unusablePath).toBe(homeFile(home));
  });

  it('leaves a broken file untouched on disk', () => {
    const { home, root } = directories();
    mkdirSync(path.join(home, '.janissary'), { recursive: true });
    writeFileSync(homeFile(home), '{ broken', 'utf8');

    readRolesFile(home, root);

    expect(readFileSync(homeFile(home), 'utf8')).toBe('{ broken');
  });

  it('reports a file that is not a set of roles', () => {
    const { home, root } = directories();
    writeJson(homeFile(home), ['not', 'a', 'set']);

    const read = readRolesFile(home, root);

    expect(read.source).toBe('default');
    expect(read.problem).toBe(`roles.json is not a set of roles at ${homeFile(home)} — showing default roles.`);
  });

  it('reports a roles path that cannot be read as a creation problem', () => {
    const { home, root } = directories();
    mkdirSync(path.join(home, '.janissary'), { recursive: true });
    // A directory where the file belongs makes every write of it fail, including the creation.
    mkdirSync(homeFile(home), { recursive: true });

    const read = readRolesFile(home, root);

    expect(read.source).toBe('default');
    expect(read.roles).toEqual(DEFAULT_ROLES);
    expect(read.problem).toContain(`roles.json could not be read at ${homeFile(home)} — showing default roles.`);
  });
});

describe('writing the roles in effect', () => {
  it('round trips special and numeric names in the supplied order with all role data intact', () => {
    const { home, root } = directories();
    const file = projectFile(root);
    const roles = ['10', 'review', '__proto__', '2', 'a"b', String.raw`c\d`, '1'].map((name) => ({
      name, description: `Description for ${name}.`, commands: ['future command', 'browser goto', 'future command'],
      entries: [{ harness: 'codex', model: 'same', effort: 'xhigh' }, { harness: 'codex', model: 'same' }],
    }));

    expect(writeRolesFile(file, roles)).toBe(true);
    const text = readFileSync(file, 'utf8');
    const positions = roles.map(({ name }) => text.indexOf(`${JSON.stringify(name)}:`));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual(positions.toSorted((left, right) => left - right));
    expect(Object.hasOwn(readJson(file), '__proto__')).toBe(true);
    expect(readRolesFile(home, root).roles).toEqual(roles);
  });

  it('reads hand-written keys in textual order and retains last-value JSON semantics', () => {
    const { home, root } = directories();
    writeJson(homeFile(home), String.raw`{
      "10": {"description":"Earlier", "entries":[]},
      "__proto__": {"description":"Nested punctuation }, \"2\": [", "entries":[{"harness":"codex","model":"same"},{"harness":"codex","model":"same"}]},
      "\u0032": {"description":"Two", "entries":[]},
      "10": {"description":"Later", "entries":[]}
    }`);

    const read = readRolesFile(home, root);
    expect(read.problem).toBeUndefined();
    expect(read.roles.map(({ name }) => name)).toEqual(['10', '__proto__', '2']);
    expect(read.roles[0].description).toBe('Later');
    expect(read.roles[1].description).toBe('Nested punctuation }, "2": [');
    expect(read.roles[1].entries).toEqual([{ harness: 'codex', model: 'same' }, { harness: 'codex', model: 'same' }]);
  });

  it('preserves the original and removes partial temporary output after a write failure', async () => {
    const { home, root } = directories();
    const file = homeFile(home);
    writeJson(file, { review: { description: A_ROLE.description, entries: [] } });
    const before = readFileSync(file, 'utf8');
    const actual = await vi.importActual<typeof FileSystem>('node:fs');
    vi.mocked(writeFileSync).mockImplementationOnce((temporary) => {
      actual.writeFileSync(temporary, '{ partial');
      throw new Error('Disk full');
    });

    expect(writeRolesFile(file, DEFAULT_ROLES)).toBe(false);
    expect(readFileSync(file, 'utf8')).toBe(before);
    expect(readdirSync(path.dirname(file))).toEqual(['roles.json']);
    expect(readRolesFile(home, root).roles).toEqual([A_ROLE]);
  });

  it('preserves the original and cleans temporary output after replacement fails', () => {
    const { home, root } = directories();
    const file = projectFile(root);
    writeJson(file, { review: { description: A_ROLE.description, entries: [] } });
    const before = readFileSync(file, 'utf8');
    vi.mocked(renameSync).mockImplementationOnce(() => { throw new Error('Replacement refused'); });

    expect(writeRolesFile(file, DEFAULT_ROLES)).toBe(false);
    expect(readFileSync(file, 'utf8')).toBe(before);
    expect(readdirSync(path.dirname(file))).toEqual(['roles.json']);
    expect(readRolesFile(home, root).roles).toEqual([A_ROLE]);
  });

  it('preserves destination permissions on a successful replacement', () => {
    const { root } = directories();
    const file = projectFile(root);
    writeJson(file, {});
    chmodSync(file, 0o600);

    expect(writeRolesFile(file, [A_ROLE])).toBe(true);
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  it('writes the roles object keyed by name in order, with effort only when stored', () => {
    const { home, root } = directories();
    const file = projectFile(root);
    const roles: Role[] = [
      {
        name: 'planning',
        description: 'Plans.',
        entries: [
          { harness: 'codex', model: 'gpt-6-sol', effort: 'xhigh' },
          { harness: 'claude', model: 'claude-opus-5-5' },
        ],
        commands: ['future command', 'browser goto', 'future command'],
      },
      A_ROLE,
    ];

    expect(writeRolesFile(file, roles)).toBe(true);

    expect(readJson(file)).toEqual({
      planning: {
        description: 'Plans.',
        entries: [{ harness: 'codex', model: 'gpt-6-sol', effort: 'xhigh' }, { harness: 'claude', model: 'claude-opus-5-5' }],
        commands: ['future command', 'browser goto', 'future command'],
      },
      review: { description: 'Second pair of eyes.', entries: [], commands: [] },
    });
    expect(Object.keys(readJson(file).planning)).toEqual(['description', 'entries', 'commands']);
    expect(Object.keys(readJson(file))).toEqual(['planning', 'review']);
    expect(readRolesFile(home, root).roles).toEqual(roles);
  });

  it('reports a write that cannot happen rather than throwing', () => {
    const { root } = directories();
    mkdirSync(projectFile(root), { recursive: true });

    expect(writeRolesFile(projectFile(root), DEFAULT_ROLES)).toBe(false);
    expect(existsSync(projectFile(root))).toBe(true);
  });
});
