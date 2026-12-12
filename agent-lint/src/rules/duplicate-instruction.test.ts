import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ruleRegistry } from '../rule-registry.js';
import type { LintFile } from '../rule.js';
import { runCli } from '../run-cli.js';
import type { CliIo } from '../run-cli.js';
import { duplicateInstruction } from './duplicate-instruction.js';

const fixtureDir = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  'test-fixtures',
  'duplicate-instruction',
);
const explanation = 'An instruction should appear only once in a file.';
const base = 'Run the tests first always before pushing.';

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
    ruleId: 'duplicate-instruction',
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
  duplicateInstruction.check(file, (line, column, message) => {
    reports.push({ line, column, message });
  });
  return reports;
}

function duplicateOf(line: number, column = 1): { line: number; column: number; message: string } {
  return { line, column, message: 'Duplicate of line 1' };
}

describe('duplicate-instruction rule', () => {
  it('reports a repeated line through the registry at warn with the seven NDJSON fields', () => {
    const { code, violations, out, err } = runFixture();
    expect(code).toBe(0);
    expect(err).toEqual([]);
    expect(violations).toEqual([violation('main.md', 9, 3, 'Duplicate of line 3')]);
    expect(out[0]).toBe(`${JSON.stringify(violation('main.md', 9, 3, 'Duplicate of line 3'))}\n`);
  });

  it('does not compare the same line across files', () => {
    const { violations } = runFixture();
    expect(violations.filter((entry) => entry.file === 'other.md')).toEqual([]);
    expect(runRuleDirectly(`${base}\n`)).toEqual([]);
    expect(runRuleDirectly(`${base}\n`)).toEqual([]);
  });

  it('has the verbatim explanation', () => {
    expect(duplicateInstruction.id).toBe('duplicate-instruction');
    expect(duplicateInstruction.explanation).toBe(explanation);
  });

  it('reports a third copy against the first line at its first non-blank character', () => {
    const text = [
      base,
      'Choose a different example sentence entirely here.',
      '\tRUN THE TESTS FIRST ALWAYS BEFORE PUSHING.',
      base,
      '',
    ].join('\n');
    expect(runRuleDirectly(text)).toEqual([
      { line: 3, column: 2, message: 'Duplicate of line 1' },
      duplicateOf(4),
    ]);
  });

  it('matches lines differing only in case, emphasis, or punctuation', () => {
    expect(runRuleDirectly(`${base}\nRUN THE TESTS FIRST ALWAYS BEFORE PUSHING\n`)).toEqual([
      duplicateOf(2),
    ]);
    expect(
      runRuleDirectly(`${base}\n**Run** *the* tests first, always before pushing!\n`),
    ).toEqual([duplicateOf(2)]);
  });

  it('matches lines differing only in a list, numbered, checkbox, or blockquote marker', () => {
    for (const variant of [
      '- Run the tests first always before pushing.',
      '* Run the tests first always before pushing.',
      '+ Run the tests first always before pushing.',
      '1. Run the tests first always before pushing.',
      '12) Run the tests first always before pushing.',
      '- [ ] Run the tests first always before pushing.',
      '- [x] Run the tests first always before pushing.',
      '- [X] Run the tests first always before pushing.',
      '> Run the tests first always before pushing.',
      '> > Run the tests first always before pushing.',
      '>> Run the tests first always before pushing.',
    ]) {
      expect(runRuleDirectly(`${base}\n${variant}\n`)).toEqual([duplicateOf(2)]);
    }
  });

  it('matches a line differing only by a trailing carriage return', () => {
    expect(runRuleDirectly(`${base}\r\n${base}\n`)).toEqual([duplicateOf(2)]);
    expect(runRuleDirectly(`${base}\n${base}\r\n`)).toEqual([duplicateOf(2)]);
  });

  it('does not strip markers after leading whitespace or a ten-digit marker', () => {
    expect(runRuleDirectly(`${base}\n  1. ${base}\n`)).toEqual([]);
    expect(runRuleDirectly(`${base}\n  [x] ${base}\n`)).toEqual([]);
    expect(runRuleDirectly(`${base}\n1234567890. ${base}\n`)).toEqual([]);
  });

  it('does not report lines differing only inside a code span, but reports identical ones', () => {
    const first = 'Run `npm test` before every push today.';
    const second = 'Run `npm run lint` before every push today.';
    expect(runRuleDirectly(`${first}\n${second}\n`)).toEqual([]);
    expect(runRuleDirectly(`${first}\n${first}\n`)).toEqual([duplicateOf(2)]);
  });

  it('does not report repeated headings, table rows, colon lines, or short lines', () => {
    expect(runRuleDirectly(`## ${base}\n## ${base}\n`)).toEqual([]);
    expect(runRuleDirectly(`| ${base} |\n| ${base} |\n`)).toEqual([]);
    const colonLine = 'Run the tests first always before pushing:';
    expect(runRuleDirectly(`${colonLine}\n${colonLine}\n`)).toEqual([]);
    expect(runRuleDirectly(`${colonLine}   \n${colonLine}\t\n`)).toEqual([]);
    expect(runRuleDirectly('Run the tests first.\nRun the tests first.\n')).toEqual([]);
  });

  it('reports a repeated line of exactly five words and a seven-hash line', () => {
    const fiveWords = 'Run the tests first always.';
    expect(runRuleDirectly(`${fiveWords}\n${fiveWords}\n`)).toEqual([duplicateOf(2)]);
    expect(runRuleDirectly(`####### ${base}\n####### ${base}\n`)).toEqual([duplicateOf(2)]);
  });

  it('does not report or seed from lines in a fence or lines that are only a code span', () => {
    expect(runRuleDirectly(`\`\`\`\n${base}\n${base}\n\`\`\`\n`)).toEqual([]);
    expect(runRuleDirectly(`\`\`\`\n${base}\n\`\`\`\n${base}\n`)).toEqual([]);
    expect(runRuleDirectly('`Run the tests first always before pushing.`\n`Run the tests first always before pushing.`\n')).toEqual(
      [],
    );
  });
});
