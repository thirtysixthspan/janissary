import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ruleRegistry } from '../rule-registry.js';
import type { LintFile } from '../rule.js';
import { runCli } from '../run-cli.js';
import type { CliIo } from '../run-cli.js';
import { emptyLinkDestination } from './empty-link-destination.js';

const fixtureDir = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  'test-fixtures',
  'empty-link-destination',
);
const explanation = 'A Markdown link must have a real destination.';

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

function violation(line: number, column: number, destination: string): Violation {
  return {
    ruleId: 'empty-link-destination',
    explanation,
    file: 'main.md',
    line,
    column,
    severity: 'error',
    message: `Link destination is empty or a placeholder: ${destination}`,
  };
}

function atLine(violations: Violation[], line: number): Violation[] {
  return violations.filter((entry) => entry.file === 'main.md' && entry.line === line);
}

function runRuleDirectly(text: string) {
  const reports: { line: number; column: number; message: string }[] = [];
  const file: LintFile = {
    path: 'main.md',
    absolutePath: path.join(fixtureDir, 'main.md'),
    text,
    configDir: fixtureDir,
  };
  emptyLinkDestination.check(file, (line, column, message) => {
    reports.push({ line, column, message });
  });
  return reports;
}

describe('empty-link-destination rule', () => {
  it('reports empty destinations at the opening bracket through the registry with the seven NDJSON fields', () => {
    const { code, violations, err } = runFixture();
    expect(code).toBe(1);
    expect(err).toEqual([]);
    for (const line of [3, 4, 5]) {
      expect(atLine(violations, line)).toEqual([violation(line, 1, '')]);
    }
    expect(atLine(violations, 3)[0]?.message.endsWith(': ')).toBe(true);
  });

  it('reports a # destination on links, images and reference definitions, including an inline // link', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 6)).toEqual([violation(6, 1, '#')]);
    expect(atLine(violations, 7)).toEqual([violation(7, 2, '#')]);
    expect(atLine(violations, 8)).toEqual([violation(8, 1, '#')]);
    expect(atLine(violations, 18)).toEqual([violation(18, 1, '#')]);
  });

  it('reports each case-sensitive placeholder destination verbatim', () => {
    const { violations } = runFixture();
    const placeholders = ['TODO', 'TBD', 'FIXME', 'XXX', 'PLACEHOLDER', '.'];
    placeholders.forEach((destination, index) => {
      const line = 9 + index;
      expect(atLine(violations, line)).toEqual([violation(line, 1, destination)]);
    });
  });

  it('does not report a real fragment, a // reference definition, a lowercase todo, or links in code', () => {
    const { violations } = runFixture();
    for (const line of [15, 16, 17, 20, 22]) {
      expect(atLine(violations, line)).toEqual([]);
    }
  });

  it('reports only the fixture lines above', () => {
    const { violations } = runFixture();
    expect(violations.map((entry) => entry.line)).toEqual([
      3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 18,
    ]);
  });

  it('trims an angle destination for the check but keeps it untrimmed in the message', () => {
    expect(runRuleDirectly('[x](< # >)\n')).toEqual([
      { line: 1, column: 1, message: 'Link destination is empty or a placeholder:  # ' },
    ]);
    expect(runRuleDirectly('[x](< >)\n')).toEqual([
      { line: 1, column: 1, message: 'Link destination is empty or a placeholder:  ' },
    ]);
  });

  it('does not report a real destination or a lowercase placeholder through a direct check', () => {
    expect(runRuleDirectly('[x](#setup) [x](todo) [x](target.md)\n')).toEqual([]);
    expect(runRuleDirectly('[//]: # (comment)\n')).toEqual([]);
  });
});
