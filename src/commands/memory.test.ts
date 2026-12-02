import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../managers.js';
import { runMemoryAction } from '../memory/actions.js';
import { MEMORY_USAGE } from '../memory/command.js';
import { initMemoryDirectory, memoryStorePath } from '../memory/directory.js';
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
    expect(MEMORY_USAGE.split('\n')).toHaveLength(7);
  });

  it.each(['memory list', `memory open ${STORE}`])('prints the usage text for %s until list and open land', (input) => {
    expect(printed(input)).toBe(MEMORY_USAGE);
  });
});

describe('memory command registration', () => {
  it('sits right after mcp and declares seven forms with record first', () => {
    const names = coreCommands.map((candidate) => candidate.name);
    expect(names[names.indexOf('mcp') + 1]).toBe('memory');
    expect(COMMAND_FORMS.memory.forms).toEqual([
      'memory record', 'memory search', 'memory get', 'memory update', 'memory remove', 'memory list', 'memory open',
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
