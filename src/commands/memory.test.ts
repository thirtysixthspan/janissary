import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../managers.js';
import { runMemoryAction } from '../memory/actions.js';
import { MEMORY_USAGE } from '../memory/command.js';
import { initMemoryDirectory, memoryStorePath } from '../memory/directory.js';
import { closeMemoryStore, openMemoryStore } from '../memory/store.js';
import { COMMAND_FORMS } from './forms.js';
import { coreCommands, findCommand } from './index.js';
import { command } from './memory.js';

const STORE = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';
const OTHER_STORE = '5c1f0a2e-3b4d-4e6f-9a8b-7c6d5e4f3a21';
const roots: string[] = [];

type Entry = { input: string; output: string };

function useProject(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'janus-memory-command-'));
  roots.push(root);
  initMemoryDirectory(root);
  return root;
}

beforeEach(() => {
  useProject();
});

afterEach(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
  roots.length = 0;
});

function run(input: string, invocation?: { invocationId: string }) {
  const append = vi.fn<(label: string, entry: Entry) => void>();
  const appendForInvocation = vi.fn<(label: string, entry: Entry, invocationId: string) => void>();
  const managers = { tab: { append, appendForInvocation } } as unknown as Managers;
  command.run(input, { label: 'janus', index: 0 }, managers, invocation as never);
  return { append, appendForInvocation };
}

function printed(input: string): string {
  const { append } = run(input);
  expect(append).toHaveBeenCalledTimes(1);
  return append.mock.calls[0][1].output;
}

describe('memory command run forms', () => {
  it('prints the same text as the runner for each of the five run forms', () => {
    const recorded = printed(`memory record ${STORE} --title handler --ref src/a.ts "createHandler registers validateQuestionArgs"`);
    expect(recorded).toBe(
      runMemoryAction({
        memory: OTHER_STORE,
        action: 'record',
        title: 'handler',
        refs: ['src/a.ts'],
        content: 'createHandler registers validateQuestionArgs',
      }).text,
    );
    expect(JSON.parse(recorded)).toEqual({ id: 1 });
    expect(printed(`memory search ${STORE} "question args"`)).toBe(
      runMemoryAction({ memory: STORE, action: 'search', query: 'question args' }).text,
    );
    expect(JSON.parse(printed(`memory search ${STORE} "question args"`))[0].title).toBe('handler');
    expect(printed(`memory get ${STORE} 1`)).toBe(runMemoryAction({ memory: STORE, action: 'get', id: 1 }).text);
    expect(printed(`memory update ${STORE} 1 --content "new text"`)).toBe(
      runMemoryAction({ memory: STORE, action: 'update', id: 1, content: 'new text' }).text,
    );
    expect(printed(`memory remove ${STORE} 1`)).toBe('{"id":1}');
    expect(printed(`memory get ${STORE} 1`)).toBe(`No memory 1 in store ${STORE}.`);
  });

  it('prints identical compact JSON for whole-store and filtered export', () => {
    printed(`memory record ${STORE} --title build-memory --ref src/a.ts "full note body"`);
    printed(`memory record ${STORE} "another note"`);
    const whole = printed(`memory export ${STORE}`);
    expect(whole).toBe(runMemoryAction({ memory: STORE, action: 'export' }).text);
    const records = JSON.parse(whole) as Array<{ id: number; title: string; content: string; refs: string[] }>;
    expect(records.map((record) => record.id)).toEqual([1, 2]);
    expect(records[0]).toMatchObject({ id: 1, title: 'build-memory', content: 'full note body', refs: ['src/a.ts'] });
    const filtered = printed(`memory export ${STORE} "build-memory"`);
    expect(filtered).toBe(runMemoryAction({ memory: STORE, action: 'export', query: 'build-memory' }).text);
    expect(JSON.parse(filtered)).toEqual([records[0]]);
    expect(printed(`memory export ${STORE} -- "build-memory"`)).toBe(filtered);
    expect(printed(`memory export ${OTHER_STORE}`)).toBe('[]');
  });

  it('prints the validator text for a malformed store id and creates no file', () => {
    expect(printed('memory get not-a-uuid 1')).toBe('Invalid memory store id "not-a-uuid".');
    expect(existsSync(memoryStorePath(STORE))).toBe(false);
  });

  it('prints a runner refusal unchanged', () => {
    expect(printed(`memory get ${STORE} 1`)).toBe(`No memory 1 in store ${STORE}.`);
  });

  it('acts on the local project directory only', () => {
    printed(`memory record ${STORE} "kept here"`);
    expect(printed(`memory get ${STORE} 1`)).toContain('kept here');
    useProject();
    expect(printed(`memory get ${STORE} 1`)).toBe(`No memory 1 in store ${STORE}.`);
  });

  it('sends an invoked line to the invocation record', () => {
    const { append, appendForInvocation } = run(`memory record ${STORE} "x"`, { invocationId: 'inv-1' });
    expect(append).not.toHaveBeenCalled();
    expect(appendForInvocation).toHaveBeenCalledWith('janus', { input: `memory record ${STORE} "x"`, output: '{"id":1}' }, 'inv-1');
  });
});

describe('memory command usage', () => {
  it.each(['memory', 'memory bogus', `memory get ${STORE}`, 'memory list now'])('prints the usage text for %s', (input) => {
    expect(printed(input)).toBe(MEMORY_USAGE);
    expect(MEMORY_USAGE.split('\n')).toHaveLength(8);
  });

  it.each(['memory open', `memory open ${STORE} extra`])('prints the usage text for %s', (input) => {
    expect(printed(input)).toBe(MEMORY_USAGE);
  });
});

function makeStore(id: string, created: string): void {
  const handle = openMemoryStore(id);
  handle.database.prepare('UPDATE meta SET created = ?').run(created);
  closeMemoryStore(handle);
}

describe('memory list', () => {
  it('prints this project\'s stores newest first, one line each', () => {
    makeStore(STORE, '2026-11-29T10:00:00.000Z');
    makeStore(OTHER_STORE, '2026-12-01T10:00:00.000Z');
    const lines = printed('memory list').split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(new RegExp(String.raw`^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d {2}${OTHER_STORE}$`));
    expect(lines[1]).toMatch(new RegExp(String.raw`^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d {2}${STORE}$`));
  });

  it('prints No memory stores. when there are none', () => {
    expect(printed('memory list')).toBe('No memory stores.');
  });

  it('leaves out a file without a meta table and leaves no -wal or -shm file', () => {
    makeStore(STORE, '2026-11-29T10:00:00.000Z');
    const damaged = new DatabaseSync(memoryStorePath(OTHER_STORE));
    damaged.exec('CREATE TABLE records (id INTEGER)');
    damaged.close();
    const output = printed('memory list');
    expect(output).toContain(STORE);
    expect(output).not.toContain(OTHER_STORE);
    const directory = path.dirname(memoryStorePath(STORE));
    expect(readdirSync(directory).filter((name) => /-(wal|shm)$/.test(name))).toEqual([]);
  });

  it('prints the usage text for an argument and lists nothing', () => {
    makeStore(STORE, '2026-11-29T10:00:00.000Z');
    expect(printed('memory list x')).toBe(MEMORY_USAGE);
  });

  it('lists only the current directory\'s stores', () => {
    makeStore(STORE, '2026-11-29T10:00:00.000Z');
    useProject();
    makeStore(OTHER_STORE, '2026-11-30T10:00:00.000Z');
    const output = printed('memory list');
    expect(output).toContain(OTHER_STORE);
    expect(output).not.toContain(STORE);
  });

  it('sends an invoked list to the invocation record', () => {
    const { append, appendForInvocation } = run('memory list', { invocationId: 'inv-2' });
    expect(append).not.toHaveBeenCalled();
    expect(appendForInvocation).toHaveBeenCalledWith('janus', { input: 'memory list', output: 'No memory stores.' }, 'inv-2');
  });
});

describe('memory open', () => {
  function open(input: string) {
    const executeCommand = vi.fn<(name: string, text: string, label: string, index: number) => Promise<unknown>>();
    const append = vi.fn<(label: string, entry: Entry) => void>();
    const managers = { tab: { append, appendForInvocation: vi.fn() }, command: { executeCommand } } as unknown as Managers;
    command.run(input, { label: 'janus', index: 3 }, managers);
    return { append, executeCommand };
  }

  it('prints the store-id text for a malformed id and dispatches nothing', () => {
    const { append, executeCommand } = open('memory open ABC');
    expect(append.mock.calls[0][1].output).toBe('Invalid memory store id "ABC".');
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('prints No memory store for a missing file and dispatches nothing', () => {
    const { append, executeCommand } = open(`memory open ${STORE}`);
    expect(append.mock.calls[0][1].output).toBe(`No memory store "${STORE}".`);
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('dispatches sql file with the unquoted absolute path, even when it holds a space', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janus memory open '));
    roots.push(root);
    initMemoryDirectory(root);
    makeStore(STORE, '2026-11-29T10:00:00.000Z');
    const { append, executeCommand } = open(`memory open ${STORE}`);
    expect(executeCommand).toHaveBeenCalledTimes(1);
    expect(executeCommand).toHaveBeenCalledWith('sql', `sql file ${memoryStorePath(STORE)}`, 'janus', 3);
    expect(memoryStorePath(STORE)).toContain('janus memory open ');
    expect(append).not.toHaveBeenCalled();
  });
});

describe('memory command registration', () => {
  it('sits right after mcp and declares eight forms with record first', () => {
    const names = coreCommands.map((candidate) => candidate.name);
    expect(names[names.indexOf('mcp') + 1]).toBe('memory');
    expect(COMMAND_FORMS.memory.forms).toEqual([
      'memory record', 'memory search', 'memory export', 'memory get', 'memory update', 'memory remove', 'memory list',
      'memory open',
    ]);
  });

  it('claims a first word of memory in any case and nothing longer', () => {
    expect(command.match('MEMORY record')).toBe(true);
    expect(command.match('memory')).toBe(true);
    expect(command.match('memoryfoo')).toBe(false);
    expect(findCommand('memory', 'memory')).toBe(command);
    expect(findCommand('memory', 'MEMORY record x')).toBe(command);
    expect(findCommand('memoryfoo', 'memoryfoo')).not.toBe(command);
  });
});
