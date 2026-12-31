import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { runCli } from './run-cli.js';
import type { CliIo } from './run-cli.js';
import { defaultRuleSeverities, ruleRegistry } from './rule-registry.js';
import type { LintFile, Rule } from './rule.js';

const cliDir = path.resolve(import.meta.dirname, '..', 'test-fixtures', 'engine', 'cli');
const atCli = (...parts: string[]) => path.join(cliDir, ...parts);
const engineDir = path.resolve(import.meta.dirname, '..', 'test-fixtures', 'engine');
const atEngine = (...parts: string[]) => path.join(engineDir, ...parts);

function lineFor(file: string, severity: string, ruleId = 'stub-rule', message = 'stub problem'): string {
  return `{"ruleId":"${ruleId}","explanation":"Stub rule explanation.","file":"${file}","line":2,"column":5,"severity":"${severity}","message":"${message}"}\n`;
}

function setupTwoRules() {
  const ruleFor = (id: string): Rule => ({
    id,
    explanation: 'Stub rule explanation.',
    check: (_file, report) => {
      report(2, 5, `${id} problem`);
    },
  });
  const out: string[] = [];
  const err: string[] = [];
  const reads: string[] = [];
  const io: CliIo = {
    readFile: (absolutePath) => {
      reads.push(absolutePath);
      return 'text';
    },
    writeOut: (line) => out.push(line),
    writeErr: (line) => err.push(line),
  };
  return { out, err, reads, io, registry: { 'rule-a': ruleFor('rule-a'), 'rule-b': ruleFor('rule-b') } };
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
    ['a missing --file value', ['--file'], "Option '--file <value>' argument missing"],
    ['an empty --file value', ['--file='], '--file requires a non-empty pattern'],
    ['a missing --rule value', ['--rule'], "Option '--rule <value>' argument missing"],
    ['an empty --rule value', ['--rule='], '--rule requires a non-empty rule id'],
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

  it('lints --file files with no config file present, as errors', () => {
    const h = setup();
    const code = runCli(['--file', 'a.md', '--file', 'b.md'], engineDir, h.registry, h.io);
    expect(code).toBe(1);
    expect(h.out).toEqual([lineFor('a.md', 'error'), lineFor('b.md', 'error')]);
    expect(h.err).toEqual([]);
    expect(h.reads).toEqual([atEngine('a.md'), atEngine('b.md')]);
  });

  it('uses the config in the working directory for --file files when no --config is given', () => {
    const h = setup();
    const code = runCli(['--file', 'a.md'], cliDir, h.registry, h.io);
    expect(code).toBe(1);
    expect(h.out).toEqual([lineFor('a.md', 'error')]);
    expect(h.err).toEqual([]);
    expect(h.reads).toEqual([atCli('a.md')]);
  });

  it('still requires a named --config to exist alongside --file', () => {
    const h = setup();
    const code = runCli(['--config', 'missing.json', '--file', 'a.md'], engineDir, h.registry, h.io);
    expect(code).toBe(2);
    expect(h.out).toEqual([]);
    expect(h.err).toEqual([
      `{"error":"config","message":${JSON.stringify(`cannot read config file "${atEngine('missing.json')}": ENOENT`)}}\n`,
    ]);
    expect(h.reads).toEqual([]);
  });

  it('expands --file globs, deduplicates overlaps, and sorts the matches', () => {
    const h = setup();
    const code = runCli(['--file', 'b.md', '--file', '*.md', '--file', 'a.md'], engineDir, h.registry, h.io);
    expect(code).toBe(1);
    expect(h.out).toEqual([lineFor('a.md', 'error'), lineFor('b.md', 'error'), lineFor('Z.md', 'error')]);
    expect(h.err).toEqual([]);
    expect(h.reads).toEqual([atEngine('a.md'), atEngine('b.md'), atEngine('Z.md')]);
  });

  it('accepts an absolute --file path and reports it relative to the working directory', () => {
    const h = setup();
    const code = runCli(['--file', atEngine('a.md')], engineDir, h.registry, h.io);
    expect(code).toBe(1);
    expect(h.out).toEqual([lineFor('a.md', 'error')]);
    expect(h.reads).toEqual([atEngine('a.md')]);
  });

  it('accepts the --file=<pattern> form for a pattern starting with a dash', () => {
    const h = setup();
    const code = runCli(['--file=-missing.md'], engineDir, h.registry, h.io);
    expect(code).toBe(2);
    expect(h.out).toEqual([]);
    expect(h.err).toEqual(['{"error":"config","message":"files pattern \\"-missing.md\\" matches no file"}\n']);
    expect(h.reads).toEqual([]);
  });

  it('lets --file files replace the config files list while keeping config rules', () => {
    const h = setup();
    const code = runCli(['--file', 'b.md', '--config', 'warn.json'], cliDir, h.registry, h.io);
    expect(code).toBe(0);
    expect(h.out).toEqual([lineFor('b.md', 'warn')]);
    expect(h.err).toEqual([]);
    expect(h.reads).toEqual([atCli('b.md')]);
  });

  it('applies config ignores when no --file files are given', () => {
    const h = setup();
    const code = runCli(['--config', 'ignores.json'], cliDir, h.registry, h.io);
    expect(code).toBe(1);
    expect(h.out).toEqual([lineFor('a.md', 'error')]);
    expect(h.reads).toEqual([atCli('a.md')]);
  });

  it('lints a --file file even when config ignores would remove it', () => {
    const h = setup();
    const code = runCli(['--config', 'ignores.json', '--file', 'b.md'], cliDir, h.registry, h.io);
    expect(code).toBe(1);
    expect(h.out).toEqual([lineFor('b.md', 'error')]);
    expect(h.reads).toEqual([atCli('b.md')]);
  });

  it('exits 2 naming a --file pattern that matches nothing', () => {
    const h = setup();
    const code = runCli(['--file', 'missing-*.md'], engineDir, h.registry, h.io);
    expect(code).toBe(2);
    expect(h.out).toEqual([]);
    expect(h.err).toEqual(['{"error":"config","message":"files pattern \\"missing-*.md\\" matches no file"}\n']);
    expect(h.reads).toEqual([]);
  });

  it('exits 2 naming a --file pattern that matches only a directory', () => {
    const h = setup();
    const code = runCli(['--file', 'sub'], engineDir, h.registry, h.io);
    expect(code).toBe(2);
    expect(h.out).toEqual([]);
    expect(h.err).toEqual(['{"error":"config","message":"files pattern \\"sub\\" matches no file"}\n']);
    expect(h.reads).toEqual([]);
  });

  it('gives every registered rule a default severity', () => {
    expect(Object.keys(defaultRuleSeverities).sort()).toEqual(Object.keys(ruleRegistry).sort());
    expect(defaultRuleSeverities).toEqual({
      'broken-relative-link': 'error',
      'unclosed-code-fence': 'error',
      'empty-link-destination': 'error',
      'placeholder-marker': 'error',
      'invisible-unicode': 'error',
      'hardcoded-secret': 'error',
      'duplicate-instruction': 'error',
      'duplicate-block-across-files': 'error',
      'filler-phrase': 'error',
      'generic-instruction': 'error',
      'missing-task-reference': 'error',
      'missing-script-reference': 'error',
      'missing-package-script': 'error',
      'instruction-override': 'error',
      'overlong-instruction': 'error',
    });
  });

  it('runs only the --rule named rule, at its configured severity, over config files', () => {
    const h = setup();
    const code = runCli(['--rule', 'stub-rule'], cliDir, h.registry, h.io);
    expect(code).toBe(1);
    expect(h.out).toEqual([lineFor('a.md', 'error'), lineFor('b.md', 'error')]);
    expect(h.err).toEqual([]);
    expect(h.reads).toEqual([atCli('a.md'), atCli('b.md')]);
  });

  it('runs only the --rule named rules from --file files with no config', () => {
    const h = setupTwoRules();
    const code = runCli(['--file', 'a.md', '--rule', 'rule-b'], engineDir, h.registry, h.io);
    expect(code).toBe(1);
    expect(h.out).toEqual([lineFor('a.md', 'error', 'rule-b', 'rule-b problem')]);
    expect(h.err).toEqual([]);
    expect(h.reads).toEqual([atEngine('a.md')]);
  });

  it('accumulates repeated --rule flags and runs a repeated rule once', () => {
    const h = setupTwoRules();
    const code = runCli(['--file', 'a.md', '--rule', 'rule-b', '--rule', 'rule-a', '--rule', 'rule-b'], engineDir, h.registry, h.io);
    expect(code).toBe(1);
    expect(h.out).toEqual([
      lineFor('a.md', 'error', 'rule-a', 'rule-a problem'),
      lineFor('a.md', 'error', 'rule-b', 'rule-b problem'),
    ]);
    expect(h.reads).toEqual([atEngine('a.md')]);
  });

  it('does not run a --rule named rule a config sets to off', () => {
    const h = setup();
    const code = runCli(['--config', 'off.json', '--file', 'a.md', '--rule', 'stub-rule'], cliDir, h.registry, h.io);
    expect(code).toBe(0);
    expect(h.out).toEqual([]);
    expect(h.err).toEqual([]);
    expect(h.calls).toEqual([]);
    expect(h.reads).toEqual([atCli('a.md')]);
  });

  it('does not run a --rule named rule the config does not list', () => {
    const h = setupTwoRules();
    const code = runCli(['--config', 'one-rule.json', '--file', 'a.md', '--rule', 'rule-b'], cliDir, h.registry, h.io);
    expect(code).toBe(0);
    expect(h.out).toEqual([]);
    expect(h.err).toEqual([]);
    expect(h.reads).toEqual([atCli('a.md')]);
  });

  it('exits 2 naming an unknown --rule id before reading any file', () => {
    const h = setup();
    const code = runCli(['--file', 'a.md', '--rule', 'nope'], engineDir, h.registry, h.io);
    expect(code).toBe(2);
    expect(h.out).toEqual([]);
    expect(h.err).toEqual(['{"error":"config","message":"unknown rule id \\"nope\\""}\n']);
    expect(h.reads).toEqual([]);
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
