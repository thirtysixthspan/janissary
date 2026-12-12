import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ruleRegistry } from '../rule-registry.js';
import type { LintFile } from '../rule.js';
import { runCli } from '../run-cli.js';
import type { CliIo } from '../run-cli.js';
import { fillerPhrase } from './filler-phrase.js';

const fixtureDir = path.resolve(import.meta.dirname, '..', '..', 'test-fixtures', 'filler-phrase');
const explanation =
  'Instruction files should not contain filler phrases that add tokens without information.';

interface Violation {
  ruleId: string;
  explanation: string;
  file: string;
  line: number;
  column: number;
  severity: string;
  message: string;
}

function runFixture() {
  const out: string[] = [];
  const err: string[] = [];
  const io: CliIo = {
    readFile: (absolutePath) => readFileSync(absolutePath, 'utf8'),
    writeOut: (line) => out.push(line),
    writeErr: (line) => err.push(line),
  };
  const code = runCli(['--config', 'agent-lint.config.json'], fixtureDir, ruleRegistry, io);
  const violations = out.map((line) => JSON.parse(line) as Violation);
  return { code, violations, out, err };
}

function violation(file: string, line: number, column: number, message: string): Violation {
  return {
    ruleId: 'filler-phrase',
    explanation,
    file,
    line,
    column,
    severity: 'warn',
    message,
  };
}

function runRuleDirectly(text: string) {
  const reports: { line: number; column: number; message: string }[] = [];
  const file: LintFile = {
    path: 'main.md',
    absolutePath: path.join(fixtureDir, 'main.md'),
    text,
    configDir: fixtureDir,
  };
  fillerPhrase.check(file, (line, column, message) => {
    reports.push({ line, column, message });
  });
  return reports;
}

describe('filler-phrase rule', () => {
  it('reports a filler phrase through the registry at warn with the seven NDJSON fields', () => {
    const { code, violations, out, err } = runFixture();
    expect(code).toBe(0);
    expect(err).toEqual([]);
    expect(violations).toEqual([violation('main.md', 3, 1, 'Filler phrase: In order to')]);
    expect(out[0]).toBe(
      `${JSON.stringify(violation('main.md', 3, 1, 'Filler phrase: In order to'))}\n`,
    );
  });

  it('has the verbatim explanation', () => {
    expect(fillerPhrase.id).toBe('filler-phrase');
    expect(fillerPhrase.explanation).toBe(explanation);
  });

  it('reports one phrase from each group at its first character as written', () => {
    expect(runRuleDirectly("It's worth noting that the build is slow.\n")).toEqual([
      { line: 1, column: 1, message: "Filler phrase: It's worth noting" },
    ]);
    expect(runRuleDirectly('Needless to say, the build failed.\n')).toEqual([
      { line: 1, column: 1, message: 'Filler phrase: Needless to say' },
    ]);
    expect(runRuleDirectly('In summary, the build failed.\n')).toEqual([
      { line: 1, column: 1, message: 'Filler phrase: In summary' },
    ]);
    expect(runRuleDirectly('As mentioned above, the build failed.\n')).toEqual([
      { line: 1, column: 1, message: 'Filler phrase: As mentioned above' },
    ]);
    expect(runRuleDirectly('In order to ship, run the tests.\n')).toEqual([
      { line: 1, column: 1, message: 'Filler phrase: In order to' },
    ]);
    expect(runRuleDirectly('Note that the build failed.\n')).toEqual([
      { line: 1, column: 1, message: 'Filler phrase: Note that' },
    ]);
  });

  it('reports the longer overlapping phrase once only', () => {
    expect(runRuleDirectly('Please note that the build failed.\n')).toEqual([
      { line: 1, column: 1, message: 'Filler phrase: Please note that' },
    ]);
  });

  it('reports a quoted phrase and does not report a phrase in a code span or fence', () => {
    expect(runRuleDirectly('"In conclusion, the build failed."\n')).toEqual([
      { line: 1, column: 2, message: 'Filler phrase: In conclusion' },
    ]);
    expect(runRuleDirectly('Run `in order to ship` before pushing.\n')).toEqual([]);
    expect(runRuleDirectly('```\nIn order to ship, run the tests.\n```\n')).toEqual([]);
  });

  it('reports a phrase split by one line break once, with the break shown as one space', () => {
    expect(runRuleDirectly('In order\nto ship, run the tests.\n')).toEqual([
      { line: 1, column: 1, message: 'Filler phrase: In order to' },
    ]);
    expect(runRuleDirectly('In order\r\nto ship, run the tests.\r\n')).toEqual([
      { line: 1, column: 1, message: 'Filler phrase: In order to' },
    ]);
  });
});
