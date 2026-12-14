import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { lintFiles } from './lint.js';
import type { LintFile, Rule, RuleOptions, WholeRunReport } from './rule.js';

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

function makePerFileOptionsStub(received: Array<RuleOptions | undefined>): Rule {
  return {
    id: 'per-file-options-stub',
    explanation: 'Per-file options stub explanation.',
    check: (_file, _report, options) => {
      received.push(options);
    },
  };
}

function makeWholeRunStub(overrides: {
  id?: string;
  seen?: LintFile[];
  reportsPerFile?: boolean;
  checkAll?: (files: LintFile[], report: WholeRunReport, options?: RuleOptions) => void;
} = {}): Rule {
  const rule: Rule = {
    id: overrides.id ?? 'whole-run-stub',
    explanation: 'Whole-run stub explanation.',
    check: (file, report) => {
      overrides.seen?.push(file);
      if (overrides.reportsPerFile ?? true) {
        report(2, 5, 'stub problem');
      }
    },
  };
  if (overrides.checkAll !== undefined) {
    rule.checkAll = overrides.checkAll;
  }
  return rule;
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

  it('writes whole-run findings after every per-file write, in enabled-hook order', () => {
    const events: string[] = [];
    const perFileLineFor = (id: string, file: string) =>
      `{"ruleId":"${id}","explanation":"Whole-run stub explanation.","file":"${file}","line":2,"column":5,"severity":"error","message":"stub problem"}\n`;
    const result = lintFiles(
      ['a.md', 'b.md'],
      configDir,
      [
        {
          rule: makeWholeRunStub({
            id: 'whole-run-first',
            checkAll: (_files, report) => report('a.md', 9, 1, 'first whole-run problem'),
          }),
          severity: 'error',
        },
        {
          rule: makeWholeRunStub({
            id: 'whole-run-second',
            checkAll: (_files, report) => report('b.md', 8, 2, 'second whole-run problem'),
          }),
          severity: 'error',
        },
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
      `write ${perFileLineFor('whole-run-first', 'a.md')}`,
      `write ${perFileLineFor('whole-run-second', 'a.md')}`,
      'read b.md',
      `write ${perFileLineFor('whole-run-first', 'b.md')}`,
      `write ${perFileLineFor('whole-run-second', 'b.md')}`,
      'write {"ruleId":"whole-run-first","explanation":"Whole-run stub explanation.","file":"a.md","line":9,"column":1,"severity":"error","message":"first whole-run problem"}\n',
      'write {"ruleId":"whole-run-second","explanation":"Whole-run stub explanation.","file":"b.md","line":8,"column":2,"severity":"error","message":"second whole-run problem"}\n',
    ]);
  });

  it('hands the whole-run hook the same LintFile objects in linted order', () => {
    const seen: LintFile[] = [];
    const received: LintFile[][] = [];
    const result = lintFiles(
      ['a.md', 'b.md'],
      configDir,
      [
        {
          rule: makeWholeRunStub({
            seen,
            checkAll: (files) => {
              received.push(files);
            },
          }),
          severity: 'error',
        },
      ],
      (absolutePath) => (absolutePath === at('a.md') ? 'text a' : 'text b'),
      () => undefined,
    );
    expect(result).toBe(true);
    expect(received).toHaveLength(1);
    expect(received[0]?.map((file) => file.path)).toEqual(['a.md', 'b.md']);
    expect(received[0]?.[0]).toBe(seen[0]);
    expect(received[0]?.[1]).toBe(seen[1]);
  });

  it('hands the enabled rule options record to the whole-run hook', () => {
    const received: Array<RuleOptions | undefined> = [];
    const options = { minimum_files: 2 };
    lintFiles(
      ['a.md'],
      configDir,
      [
        {
          rule: makeWholeRunStub({
            reportsPerFile: false,
            checkAll: (_files, _report, ruleOptions) => {
              received.push(ruleOptions);
            },
          }),
          severity: 'warn',
          options,
        },
      ],
      () => 'text',
      () => undefined,
    );
    expect(received).toEqual([options]);
    expect(received[0]).toBe(options);
  });

  it('hands the enabled rule options record to the per-file check', () => {
    const received: Array<RuleOptions | undefined> = [];
    const options = { minimum_files: 2 };
    lintFiles(
      ['a.md'],
      configDir,
      [
        { rule: makePerFileOptionsStub(received), severity: 'warn', options },
        { rule: makePerFileOptionsStub(received), severity: 'warn' },
      ],
      () => 'text',
      () => undefined,
    );
    expect(received).toEqual([options, undefined]);
    expect(received[0]).toBe(options);
  });

  it('returns true and writes the exact NDJSON line for an error whole-run report, path verbatim', () => {
    const writes: string[] = [];
    const result = lintFiles(
      ['a.md'],
      configDir,
      [
        {
          rule: makeWholeRunStub({
            reportsPerFile: false,
            checkAll: (_files, report) => report('verbatim/path.md', 3, 4, 'whole-run problem'),
          }),
          severity: 'error',
        },
      ],
      () => 'text',
      (line) => writes.push(line),
    );
    expect(result).toBe(true);
    expect(writes).toEqual([
      '{"ruleId":"whole-run-stub","explanation":"Whole-run stub explanation.","file":"verbatim/path.md","line":3,"column":4,"severity":"error","message":"whole-run problem"}\n',
    ]);
  });

  it('returns false and writes the exact NDJSON line for a warn whole-run report', () => {
    const writes: string[] = [];
    const result = lintFiles(
      ['a.md'],
      configDir,
      [
        {
          rule: makeWholeRunStub({
            reportsPerFile: false,
            checkAll: (_files, report) => report('a.md', 3, 4, 'whole-run problem'),
          }),
          severity: 'warn',
        },
      ],
      () => 'text',
      (line) => writes.push(line),
    );
    expect(result).toBe(false);
    expect(writes).toEqual([
      '{"ruleId":"whole-run-stub","explanation":"Whole-run stub explanation.","file":"a.md","line":3,"column":4,"severity":"warn","message":"whole-run problem"}\n',
    ]);
  });

  it('never runs the whole-run hook when a read fails, keeping earlier writes', () => {
    const events: string[] = [];
    let hookCalls = 0;
    const denied = Object.assign(new Error('permission denied'), { code: 'EACCES' });
    let thrown: unknown;
    try {
      lintFiles(
        ['a.md', 'b.md'],
        configDir,
        [
          {
            rule: makeWholeRunStub({
              checkAll: () => {
                hookCalls += 1;
              },
            }),
            severity: 'error',
          },
        ],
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
    expect(hookCalls).toBe(0);
    expect(events).toEqual([
      'read a.md',
      'write {"ruleId":"whole-run-stub","explanation":"Whole-run stub explanation.","file":"a.md","line":2,"column":5,"severity":"error","message":"stub problem"}\n',
      'read b.md',
    ]);
  });

  it('runs a declaring hook once with an empty list when the file list is empty', () => {
    const reads: string[] = [];
    const received: LintFile[][] = [];
    const result = lintFiles(
      [],
      configDir,
      [
        {
          rule: makeWholeRunStub({
            checkAll: (files) => {
              received.push(files);
            },
          }),
          severity: 'error',
        },
      ],
      (absolutePath) => {
        reads.push(absolutePath);
        return 'text';
      },
      () => undefined,
    );
    expect(result).toBe(false);
    expect(reads).toEqual([]);
    expect(received).toEqual([[]]);
  });

  it('propagates a throwing whole-run hook and never runs a later hook', () => {
    const writes: string[] = [];
    let secondHookCalls = 0;
    let thrown: unknown;
    try {
      lintFiles(
        ['a.md'],
        configDir,
        [
          {
            rule: makeWholeRunStub({
              id: 'whole-run-first',
              checkAll: (_files, report) => {
                report('a.md', 7, 1, 'first whole-run problem');
                throw new Error('hook boom');
              },
            }),
            severity: 'error',
          },
          {
            rule: makeWholeRunStub({
              id: 'whole-run-second',
              checkAll: () => {
                secondHookCalls += 1;
              },
            }),
            severity: 'error',
          },
        ],
        () => 'text',
        (line) => writes.push(line),
      );
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect(thrown instanceof Error ? thrown.message : '').toBe('hook boom');
    expect(secondHookCalls).toBe(0);
    expect(writes).toEqual([
      '{"ruleId":"whole-run-first","explanation":"Whole-run stub explanation.","file":"a.md","line":2,"column":5,"severity":"error","message":"stub problem"}\n',
      '{"ruleId":"whole-run-second","explanation":"Whole-run stub explanation.","file":"a.md","line":2,"column":5,"severity":"error","message":"stub problem"}\n',
      '{"ruleId":"whole-run-first","explanation":"Whole-run stub explanation.","file":"a.md","line":7,"column":1,"severity":"error","message":"first whole-run problem"}\n',
    ]);
  });
});
