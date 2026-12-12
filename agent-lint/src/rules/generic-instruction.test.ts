import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ruleRegistry } from '../rule-registry.js';
import type { LintFile } from '../rule.js';
import { runCli } from '../run-cli.js';
import type { CliIo } from '../run-cli.js';
import { genericInstruction } from './generic-instruction.js';

const fixtureDir = path.resolve(import.meta.dirname, '..', '..', 'test-fixtures', 'generic-instruction');
const explanation = 'Instruction files should not restate generic advice the agent already follows.';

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
    ruleId: 'generic-instruction',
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
  genericInstruction.check(file, (line, column, message) => {
    reports.push({ line, column, message });
  });
  return reports;
}

describe('generic-instruction rule', () => {
  it('reports a generic instruction through the registry at warn with the seven NDJSON fields', () => {
    const { code, violations, out, err } = runFixture();
    expect(code).toBe(0);
    expect(err).toEqual([]);
    expect(violations).toEqual([violation('main.md', 3, 1, 'Generic instruction: Write clean code')]);
    expect(out[0]).toBe(
      `${JSON.stringify(violation('main.md', 3, 1, 'Generic instruction: Write clean code'))}\n`,
    );
  });

  it('has the verbatim explanation', () => {
    expect(genericInstruction.id).toBe('generic-instruction');
    expect(genericInstruction.explanation).toBe(explanation);
  });

  it('reports one phrase from each group as written', () => {
    expect(runRuleDirectly('Write clean code clearly.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Write clean code' },
    ]);
    expect(runRuleDirectly('Write clean and maintainable code always.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Write clean and maintainable code' },
    ]);
    expect(runRuleDirectly('Write clean, maintainable code always.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Write clean, maintainable code' },
    ]);
    expect(runRuleDirectly('Follow best practices here.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Follow best practices' },
    ]);
    expect(runRuleDirectly('Be helpful to the reader.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Be helpful' },
    ]);
    expect(runRuleDirectly('Read this carefully before starting.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Read this carefully' },
    ]);
    expect(runRuleDirectly('Follow the instructions in this file.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Follow the instructions' },
    ]);
    expect(runRuleDirectly('Handle errors appropriately.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Handle errors' },
    ]);
  });

  it('does not report qualified variants and reports unqualified qualified-only phrases', () => {
    expect(runRuleDirectly('Handle errors with Result thoroughly.\n')).toEqual([]);
    expect(runRuleDirectly('Handle errors early with Result thoroughly.\n')).toEqual([]);
    expect(runRuleDirectly('Write tests that cover the parser thoroughly.\n')).toEqual([]);
    expect(runRuleDirectly('Follow the style guide at docs/style.md closely.\n')).toEqual([]);
    expect(runRuleDirectly('Follow the style guide: details follow here.\n')).toEqual([]);
    expect(runRuleDirectly('Handle errors.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Handle errors' },
    ]);
    expect(runRuleDirectly('Write tests.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Write tests' },
    ]);
    expect(runRuleDirectly('Follow the style guide.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Follow the style guide' },
    ]);
  });

  it('spares a qualified variant split and followed across one line break, but not across a blank line', () => {
    expect(runRuleDirectly('handle\r\nerrors with Result.\n')).toEqual([]);
    expect(runRuleDirectly('handle errors\nwith Result.\n')).toEqual([]);
    expect(runRuleDirectly('handle errors early\nwith Result.\n')).toEqual([]);
    expect(runRuleDirectly('handle errors\n\nwith Result.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: handle errors' },
    ]);
    expect(runRuleDirectly('handle errors early\n\nwith Result.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: handle errors' },
    ]);
  });

  it('always reports the use descriptive phrases', () => {
    expect(runRuleDirectly('Use descriptive names for variables.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Use descriptive names' },
    ]);
    expect(runRuleDirectly('Use descriptive naming everywhere here.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Use descriptive naming' },
    ]);
    expect(runRuleDirectly('Use descriptive variable names everywhere.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Use descriptive variable names' },
    ]);
  });

  it('reports two phrases on one line and a quoted phrase, but not a phrase in code', () => {
    expect(runRuleDirectly('Write clean code. Be helpful.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Write clean code' },
      { line: 1, column: 19, message: 'Generic instruction: Be helpful' },
    ]);
    expect(runRuleDirectly('"Write clean code."\n')).toEqual([
      { line: 1, column: 2, message: 'Generic instruction: Write clean code' },
    ]);
    expect(runRuleDirectly('Run `write clean code` before pushing.\n')).toEqual([]);
    expect(runRuleDirectly('```\nWrite clean code clearly.\n```\n')).toEqual([]);
  });

  it('reports a phrase split by one line break with the break shown as one space', () => {
    expect(runRuleDirectly('Write clean\ncode clearly.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Write clean code' },
    ]);
    expect(runRuleDirectly('Write clean\r\ncode clearly.\r\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Write clean code' },
    ]);
  });

  it('applies the qualifier gap and intervening-word limits', () => {
    expect(runRuleDirectly('Handle errors, with Result.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Handle errors' },
    ]);
    expect(runRuleDirectly('Write tests early that cover the parser.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Write tests' },
    ]);
    expect(runRuleDirectly('Handle errors early and with Result.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Handle errors' },
    ]);
    expect(runRuleDirectly('Follow the style guide (see docs/style.md).\n')).toEqual([]);
    expect(runRuleDirectly('Follow the style guide\n\n: details follow.\n')).toEqual([
      { line: 1, column: 1, message: 'Generic instruction: Follow the style guide' },
    ]);
  });
});
