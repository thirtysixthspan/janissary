import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { lintFiles } from './lint.js';
import type { LintFile, Rule } from './rule.js';

const configDir = '/config';
const at = (...parts: string[]) => path.join(configDir, ...parts);

function makeStub(seen?: LintFile[]): Rule {
  return {
    id: 'stub-rule',
    explanation: 'Stub rule explanation.',
    check: (file, report) => {
      seen?.push(file);
      report(2, 5, 'stub problem');
    },
  };
}

describe('lintFiles', () => {
  it('writes the exact NDJSON line and hands the stub the LintFile', () => {
    const seen: LintFile[] = [];
    const writes: string[] = [];
    const result = lintFiles(
      ['a.md'],
      configDir,
      [{ rule: makeStub(seen), severity: 'error' }],
      (absolutePath) => {
        expect(absolutePath).toBe(at('a.md'));
        return 'file text';
      },
      (line) => writes.push(line),
    );
    expect(result).toBe(true);
    expect(writes).toEqual([
      '{"ruleId":"stub-rule","explanation":"Stub rule explanation.","file":"a.md","line":2,"column":5,"severity":"error","message":"stub problem"}\n',
    ]);
    expect(seen).toEqual([{ path: 'a.md', absolutePath: at('a.md'), text: 'file text', configDir }]);
  });

  it('writes each file violations before reading the next file, in rule order', () => {
    const events: string[] = [];
    const lineFor = (file: string) =>
      `{"ruleId":"stub-rule","explanation":"Stub rule explanation.","file":"${file}","line":2,"column":5,"severity":"error","message":"stub problem"}\n`;
    const result = lintFiles(
      ['a.md', 'b.md'],
      configDir,
      [
        { rule: makeStub(), severity: 'error' },
        { rule: makeStub(), severity: 'error' },
      ],
      (absolutePath) => {
        events.push(`read ${path.relative(configDir, absolutePath)}`);
        return 'text';
      },
      (line) => events.push(`write ${line}`),
    );
    expect(result).toBe(true);
    expect(events).toEqual([
      'read a.md',
      `write ${lineFor('a.md')}`,
      `write ${lineFor('a.md')}`,
      'read b.md',
      `write ${lineFor('b.md')}`,
      `write ${lineFor('b.md')}`,
    ]);
  });

  it('carries warn severity from the config and returns false', () => {
    const writes: string[] = [];
    const result = lintFiles(
      ['a.md'],
      configDir,
      [{ rule: makeStub(), severity: 'warn' }],
      () => 'text',
      (line) => writes.push(line),
    );
    expect(result).toBe(false);
    expect(writes).toEqual([
      '{"ruleId":"stub-rule","explanation":"Stub rule explanation.","file":"a.md","line":2,"column":5,"severity":"warn","message":"stub problem"}\n',
    ]);
  });

  it('reads every file but invokes no rule when the enabled list is empty', () => {
    const reads: string[] = [];
    const writes: string[] = [];
    const result = lintFiles(
      ['a.md', 'b.md'],
      configDir,
      [],
      (absolutePath) => {
        reads.push(absolutePath);
        return 'text';
      },
      (line) => writes.push(line),
    );
    expect(result).toBe(false);
    expect(reads).toEqual([at('a.md'), at('b.md')]);
    expect(writes).toEqual([]);
  });

  it('throws cannot read with the error code and stops linting further files', () => {
    const events: string[] = [];
    const denied = Object.assign(new Error('permission denied'), { code: 'EACCES' });
    let thrown: unknown;
    try {
      lintFiles(
        ['a.md', 'b.md', 'c.md'],
        configDir,
        [{ rule: makeStub(), severity: 'error' }],
        (absolutePath) => {
          events.push(`read ${path.relative(configDir, absolutePath)}`);
          if (absolutePath === at('b.md')) {
            throw denied;
          }
          return 'text';
        },
        (line) => events.push(`write ${line}`),
      );
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect(thrown instanceof Error ? thrown.message : '').toBe('cannot read b.md: EACCES');
    expect(events).toEqual([
      'read a.md',
      'write {"ruleId":"stub-rule","explanation":"Stub rule explanation.","file":"a.md","line":2,"column":5,"severity":"error","message":"stub problem"}\n',
      'read b.md',
    ]);
  });

  it('returns false without reading or writing when the file list is empty', () => {
    const reads: string[] = [];
    const writes: string[] = [];
    const result = lintFiles(
      [],
      configDir,
      [{ rule: makeStub(), severity: 'error' }],
      (absolutePath) => {
        reads.push(absolutePath);
        return 'text';
      },
      (line) => writes.push(line),
    );
    expect(result).toBe(false);
    expect(reads).toEqual([]);
    expect(writes).toEqual([]);
  });
});
