import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { runCli } from './run-cli.js';
import type { CliIo } from './run-cli.js';
import type { LintFile, Rule } from './rule.js';

const cliDir = path.resolve(import.meta.dirname, '..', 'test-fixtures', 'engine', 'cli');
const atCli = (...parts: string[]) => path.join(cliDir, ...parts);

function lineFor(file: string, severity: string): string {
  return `{"ruleId":"stub-rule","explanation":"Stub rule explanation.","file":"${file}","line":2,"column":5,"severity":"${severity}","message":"stub problem"}\n`;
}

function setup(readFileImpl?: (absolutePath: string) => string) {
  const calls: LintFile[] = [];
  const stub: Rule = {
    id: 'stub-rule',
    explanation: 'Stub rule explanation.',
    check: (file, report) => {
      calls.push(file);
      report(2, 5, 'stub problem');
    },
  };
  const out: string[] = [];
  const err: string[] = [];
  const reads: string[] = [];
  const io: CliIo = {
    readFile: (absolutePath) => {
      reads.push(absolutePath);
      return readFileImpl ? readFileImpl(absolutePath) : 'text';
    },
    writeOut: (line) => out.push(line),
    writeErr: (line) => err.push(line),
  };
  return { calls, stub, out, err, reads, io, registry: { 'stub-rule': stub } };
}

describe('runCli', () => {
  it('exits 0 with both streams empty for the clean config', () => {
    const h = setup();
    const code = runCli(['--config', 'clean.json'], cliDir, h.registry, h.io);
    expect(code).toBe(0);
    expect(h.out).toEqual([]);
    expect(h.err).toEqual([]);
  });

  it('exits 1 with one exact NDJSON line per file for the default error config', () => {
    const h = setup();
    const code = runCli([], cliDir, h.registry, h.io);
    expect(code).toBe(1);
    expect(h.out).toEqual([lineFor('a.md', 'error'), lineFor('b.md', 'error')]);
    expect(h.err).toEqual([]);
  });

  it('exits 0 with warn lines for the warn config', () => {
    const h = setup();
    const code = runCli(['--config', 'warn.json'], cliDir, h.registry, h.io);
    expect(code).toBe(0);
    expect(h.out).toEqual([lineFor('a.md', 'warn'), lineFor('b.md', 'warn')]);
    expect(h.err).toEqual([]);
  });

  it('exits 0 with no output and no stub call for the off config, but still reads each file', () => {
    const h = setup();
    const code = runCli(['--config', 'off.json'], cliDir, h.registry, h.io);
    expect(code).toBe(0);
    expect(h.out).toEqual([]);
    expect(h.err).toEqual([]);
    expect(h.calls).toEqual([]);
    expect(h.reads).toEqual([atCli('a.md'), atCli('b.md')]);
  });

  it('uses the working directory default config with no argument', () => {
    const h = setup();
    const code = runCli([], cliDir, h.registry, h.io);
    expect(code).toBe(1);
    expect(h.out).toEqual([lineFor('a.md', 'error'), lineFor('b.md', 'error')]);
    expect(h.reads).toEqual([atCli('a.md'), atCli('b.md')]);
  });

  it('resolves a relative --config against the working directory and reports files relative to its directory', () => {
    const h = setup();
    const code = runCli(['--config', 'other/agent-lint.config.json'], cliDir, h.registry, h.io);
    expect(code).toBe(1);
    expect(h.out).toEqual([lineFor('c.md', 'error')]);
    expect(h.err).toEqual([]);
    expect(h.reads).toEqual([atCli('other', 'c.md')]);
  });

  it('uses an absolute --config path as given and reports files relative to its directory', () => {
    const h = setup();
    const code = runCli(['--config', atCli('other', 'agent-lint.config.json')], cliDir, h.registry, h.io);
    expect(code).toBe(1);
    expect(h.out).toEqual([lineFor('c.md', 'error')]);
    expect(h.err).toEqual([]);
  });

  const argumentErrors: [string, string[], string][] = [
    ['a missing --config value', ['--config'], "Option '--config <value>' argument missing"],
    ['an empty --config value', ['--config='], '--config requires a non-empty path'],
    ['the unknown flag --bogus', ['--bogus'], "Unknown option '--bogus'"],
    ['the unknown flag --help', ['--help'], "Unknown option '--help'"],
    ['the unknown flag -h', ['-h'], "Unknown option '-h'"],
    [
      'a positional argument',
      ['extra'],
      "Unexpected argument 'extra'. This command does not take positional arguments",
    ],
  ];
  for (const [name, args, message] of argumentErrors) {
    it(`exits 2 with a config error naming the bad argument for ${name}`, () => {
      const h = setup();
      const code = runCli(args, cliDir, h.registry, h.io);
      expect(code).toBe(2);
      expect(h.out).toEqual([]);
      expect(h.err).toEqual([`{"error":"config","message":${JSON.stringify(message)}}\n`]);
      expect(h.reads).toEqual([]);
      expect(h.calls).toEqual([]);
    });
  }

  it('lets the last repeated --config value win', () => {
    const h = setup();
    const code = runCli(['--config', 'clean.json', '--config', 'warn.json'], cliDir, h.registry, h.io);
    expect(code).toBe(0);
    expect(h.out).toEqual([lineFor('a.md', 'warn'), lineFor('b.md', 'warn')]);
    expect(h.err).toEqual([]);
  });

  it('exits 2 with the exact config line for an unknown rule', () => {
    const h = setup();
    const code = runCli(['--config', 'unknown.json'], cliDir, h.registry, h.io);
    expect(code).toBe(2);
    expect(h.out).toEqual([]);
    expect(h.err).toEqual(['{"error":"config","message":"unknown rule id \\"nope\\""}\n']);
  });

  it('exits 2 over 1 when reading a later file fails after an error violation', () => {
    const denied = Object.assign(new Error('permission denied'), { code: 'EACCES' });
    const h = setup((absolutePath) => {
      if (absolutePath === atCli('b.md')) {
        throw denied;
      }
      return 'text';
    });
    const code = runCli([], cliDir, h.registry, h.io);
    expect(code).toBe(2);
    expect(h.out).toEqual([lineFor('a.md', 'error')]);
    expect(h.err).toEqual(['{"error":"internal","message":"cannot read b.md: EACCES"}\n']);
  });
});
