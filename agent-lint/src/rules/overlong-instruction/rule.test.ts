import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ruleRegistry } from '../../rule-registry.js';
import type { LintFile, RuleOptions } from '../../rule.js';
import { runCli } from '../../run-cli.js';
import type { CliIo } from '../../run-cli.js';
import { overlongInstruction } from './rule.js';

const fixtureDir = path.resolve(import.meta.dirname, 'fixtures');
const explanation = 'An instruction unit should be short enough to act on in one reading.';

interface Violation {
  ruleId: string;
  explanation: string;
  file: string;
  line: number;
  column: number;
  severity: string;
  message: string;
}

interface Finding {
  line: number;
  column: number;
  message: string;
}

function cliIo(out: string[], err: string[]): CliIo {
  return {
    readFile: (absolutePath) => readFileSync(absolutePath, 'utf8'),
    writeOut: (line) => out.push(line),
    writeErr: (line) => err.push(line),
  };
}

function runFixture() {
  const out: string[] = [];
  const err: string[] = [];
  const code = runCli(['--config', 'agent-lint.config.json'], fixtureDir, ruleRegistry, cliIo(out, err));
  const violations = out.map((line) => JSON.parse(line) as Violation);
  return { code, violations, out, err };
}

function violation(file: string, line: number, column: number, message: string): Violation {
  return {
    ruleId: 'overlong-instruction',
    explanation,
    file,
    line,
    column,
    severity: 'warn',
    message,
  };
}

function lintFile(text: string): LintFile {
  return {
    path: 'main.md',
    absolutePath: path.join(fixtureDir, 'main.md'),
    text,
    configDir: fixtureDir,
  };
}

function runCheck(text: string, options?: RuleOptions): Finding[] {
  const findings: Finding[] = [];
  overlongInstruction.check(
    lintFile(text),
    (line, column, message) => {
      findings.push({ line, column, message });
    },
    options,
  );
  return findings;
}

function validateOptionsOfRule(options: RuleOptions): string | undefined {
  const validateOptions = overlongInstruction.validateOptions;
  if (validateOptions === undefined) {
    throw new Error('overlong-instruction must implement validateOptions');
  }
  return validateOptions(options);
}

function words(prefix: string, count: number): string {
  return Array.from({ length: count }, (_, index) => `${prefix}${index}`).join(' ');
}

describe('overlong-instruction rule', () => {
  it('has the verbatim id and explanation and no whole-run hook', () => {
    expect(overlongInstruction.id).toBe('overlong-instruction');
    expect(overlongInstruction.explanation).toBe(explanation);
    expect(overlongInstruction.checkAll).toBeUndefined();
  });

  it('reports fixture paragraphs and list items through the registry at warn with the seven NDJSON fields', () => {
    const { code, violations, out, err } = runFixture();
    expect(code).toBe(0);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('list-items.md', 1, 1, 'Overlong list item: 6 words (maximum 5)'),
      violation('list-items.md', 3, 3, 'Overlong list item: 6 words (maximum 5)'),
      violation('list-items.md', 5, 1, 'Overlong list item: 6 words (maximum 5)'),
      violation('main.md', 3, 1, 'Overlong paragraph: 6 words (maximum 5)'),
      violation('main.md', 5, 3, 'Overlong paragraph: 6 words (maximum 5)'),
    ]);
    expect(out[0]).toBe(
      `${JSON.stringify(violation('list-items.md', 1, 1, 'Overlong list item: 6 words (maximum 5)'))}\n`,
    );
  });

  it('reports nothing at the default ceiling and once one word over', () => {
    expect(runCheck(`${words('w', 400)}\n`)).toEqual([]);
    expect(runCheck(`${words('w', 401)}\n`)).toEqual([
      { line: 1, column: 1, message: 'Overlong paragraph: 401 words (maximum 400)' },
    ]);
  });

  it('honours a custom paragraph threshold from direct options', () => {
    expect(runCheck(`${words('w', 10)}\n`, { paragraph_max_words: 10 })).toEqual([]);
    expect(runCheck(`${words('w', 11)}\n`, { paragraph_max_words: 10 })).toEqual([
      { line: 1, column: 1, message: 'Overlong paragraph: 11 words (maximum 10)' },
    ]);
  });

  it('reports an indented paragraph at its first non-blank column', () => {
    expect(runCheck(`    ${words('w', 6)}\n`, { paragraph_max_words: 5 })).toEqual([
      { line: 1, column: 5, message: 'Overlong paragraph: 6 words (maximum 5)' },
    ]);
  });

  it('reports nothing for fenced code, a table row, or a heading over the ceiling', () => {
    const long = words('w', 6);
    expect(runCheck(`\`\`\`\n${long}\n\`\`\`\n`, { paragraph_max_words: 5 })).toEqual([]);
    expect(runCheck(`| ${long} |\n`, { paragraph_max_words: 5 })).toEqual([]);
    expect(runCheck(`# ${long}\n`, { paragraph_max_words: 5 })).toEqual([]);
  });

  it('ends a block at a code-span-only line instead of joining it', () => {
    const half = words('w', 4);
    expect(runCheck(`${half}\n\`code\`\n${half}\n`, { paragraph_max_words: 5 })).toEqual([]);
  });

  it('reports nothing for empty text or text of only headings and fences', () => {
    expect(runCheck('')).toEqual([]);
    expect(runCheck('# Heading\n\n```\ncode\n```\n')).toEqual([]);
  });

  it('reports blockquoted prose as a paragraph at its first non-blank column', () => {
    expect(runCheck(`> ${words('w', 6)}\n`, { paragraph_max_words: 5 })).toEqual([
      { line: 1, column: 1, message: 'Overlong paragraph: 6 words (maximum 5)' },
    ]);
    expect(runCheck(`  > ${words('w', 6)}\n`, { paragraph_max_words: 5 })).toEqual([
      { line: 1, column: 3, message: 'Overlong paragraph: 6 words (maximum 5)' },
    ]);
  });

  it('classifies list items, flush or indented, as list items and reports no paragraph finding', () => {
    expect(runCheck(`- ${words('w', 401)}\n`)).toEqual([
      { line: 1, column: 1, message: 'Overlong list item: 401 words (maximum 200)' },
    ]);
    expect(runCheck(`  - ${words('w', 401)}\n`)).toEqual([
      { line: 1, column: 3, message: 'Overlong list item: 401 words (maximum 200)' },
    ]);
  });

  it('reports nothing for a list item at the default ceiling and once one word over', () => {
    expect(runCheck(`- ${words('w', 200)}\n`)).toEqual([]);
    expect(runCheck(`- ${words('w', 201)}\n`)).toEqual([
      { line: 1, column: 1, message: 'Overlong list item: 201 words (maximum 200)' },
    ]);
  });

  it('honours a custom list-item threshold from direct options', () => {
    expect(runCheck(`- ${words('w', 10)}\n`, { list_item_max_words: 10 })).toEqual([]);
    expect(runCheck(`- ${words('w', 11)}\n`, { list_item_max_words: 10 })).toEqual([
      { line: 1, column: 1, message: 'Overlong list item: 11 words (maximum 10)' },
    ]);
  });

  it('reports a list item over both ceilings only as a list item', () => {
    expect(
      runCheck(`- ${words('w', 6)}\n`, { list_item_max_words: 5, paragraph_max_words: 5 }),
    ).toEqual([{ line: 1, column: 1, message: 'Overlong list item: 6 words (maximum 5)' }]);
  });

  it('does not count a sub-bullet in its parent and reports the sub-bullet in its own right', () => {
    expect(runCheck(`- ${words('p', 150)}\n  - ${words('c', 210)}\n`)).toEqual([
      { line: 2, column: 3, message: 'Overlong list item: 210 words (maximum 200)' },
    ]);
  });

  it('counts continuation lines toward the item they continue', () => {
    expect(runCheck(`- ${words('p', 150)}\n  ${words('c', 110)}\n`)).toEqual([
      { line: 1, column: 1, message: 'Overlong list item: 260 words (maximum 200)' },
    ]);
  });

  it('keeps a ten-digit marker-looking line as a continuation of the item', () => {
    expect(runCheck(`- ${words('w', 4)}\n1234567890. ${words('x', 4)}\n`, { list_item_max_words: 5 })).toEqual([
      { line: 1, column: 1, message: 'Overlong list item: 9 words (maximum 5)' },
    ]);
  });

  it('reports blockquoted list items as list items at their first non-blank column', () => {
    expect(runCheck(`> - ${words('w', 6)}\n`, { list_item_max_words: 5 })).toEqual([
      { line: 1, column: 1, message: 'Overlong list item: 6 words (maximum 5)' },
    ]);
    expect(runCheck(`>> - ${words('w', 6)}\n`, { list_item_max_words: 5 })).toEqual([
      { line: 1, column: 1, message: 'Overlong list item: 6 words (maximum 5)' },
    ]);
  });

  it('accepts each option at 1 and rejects non-positive, fractional, non-finite, and non-number values', () => {
    for (const key of ['sentence_max_words', 'list_item_max_words', 'paragraph_max_words']) {
      expect(validateOptionsOfRule({ [key]: 1 })).toBeUndefined();
      for (const value of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '10']) {
        expect(validateOptionsOfRule({ [key]: value })).toBe(`${key} must be a positive integer`);
      }
    }
  });

  it('rejects an unknown option before any value and checks values in option order', () => {
    expect(validateOptionsOfRule({ minimum_words: 30 })).toBe('unknown option "minimum_words"');
    expect(validateOptionsOfRule({ minimum_words: 30, paragraph_max_words: 0 })).toBe(
      'unknown option "minimum_words"',
    );
    expect(validateOptionsOfRule({ paragraph_max_words: 0, sentence_max_words: 0 })).toBe(
      'sentence_max_words must be a positive integer',
    );
  });

  it('exits 2 with a config error when the configuration sets paragraph_max_words to 0', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'agent-lint-overlong-instruction-'));
    try {
      writeFileSync(path.join(dir, 'main.md'), `${words('w', 6)}\n`);
      writeFileSync(
        path.join(dir, 'agent-lint.config.json'),
        JSON.stringify({
          files: ['main.md'],
          rules: { 'overlong-instruction': { severity: 'warn', paragraph_max_words: 0 } },
        }),
      );
      const out: string[] = [];
      const err: string[] = [];
      const code = runCli(['--config', 'agent-lint.config.json'], dir, ruleRegistry, cliIo(out, err));
      expect(code).toBe(2);
      expect(out).toEqual([]);
      expect(err).toEqual([
        `${JSON.stringify({
          error: 'config',
          message: 'invalid option for rule "overlong-instruction": paragraph_max_words must be a positive integer',
        })}\n`,
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
