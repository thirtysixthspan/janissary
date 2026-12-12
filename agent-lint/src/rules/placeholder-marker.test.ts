import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ruleRegistry } from '../rule-registry.js';
import type { LintFile } from '../rule.js';
import { runCli } from '../run-cli.js';
import type { CliIo } from '../run-cli.js';
import { placeholderMarker } from './placeholder-marker.js';

const fixtureDir = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  'test-fixtures',
  'placeholder-marker',
);
const explanation = 'Instruction files must not contain unresolved placeholder markers.';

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

function violation(line: number, column: number, marker: string): Violation {
  return {
    ruleId: 'placeholder-marker',
    explanation,
    file: 'main.md',
    line,
    column,
    severity: 'error',
    message: `Unresolved placeholder: ${marker}`,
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
  placeholderMarker.check(file, (line, column, message) => {
    reports.push({ line, column, message });
  });
  return reports;
}

describe('placeholder-marker rule', () => {
  it('reports each uppercase word through the registry with the seven NDJSON fields', () => {
    const { code, violations, out, err } = runFixture();
    expect(code).toBe(1);
    expect(err).toEqual([]);
    const words = ['TODO', 'TBD', 'FIXME', 'XXX', 'PLACEHOLDER'];
    words.forEach((word, index) => {
      const line = 3 + index;
      expect(atLine(violations, line)).toEqual([violation(line, 1, word)]);
    });
    expect(out[0]).toBe(`${JSON.stringify(violation(3, 1, 'TODO'))}\n`);
  });

  it('reports bracketed insertions and template variables verbatim, including whitespace-only content', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 8)).toEqual([violation(8, 1, '[INSERT name]')]);
    expect(atLine(violations, 9)).toEqual([violation(9, 1, '<INSERT name>')]);
    expect(atLine(violations, 10)).toEqual([violation(10, 1, '{{name}}')]);
    expect(atLine(violations, 11)).toEqual([violation(11, 1, '{{ }}')]);
  });

  it('reports colon-suffixed words in any case without the colon', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 12)).toEqual([violation(12, 1, 'todo')]);
    expect(atLine(violations, 13)).toEqual([violation(13, 1, 'Todo')]);
    expect(atLine(violations, 14)).toEqual([violation(14, 1, 'fixme')]);
    expect(atLine(violations, 15)).toEqual([violation(15, 1, 'tbd')]);
    expect(runRuleDirectly('xxx: XxX:\n')).toEqual([
      { line: 1, column: 1, message: 'Unresolved placeholder: xxx' },
      { line: 1, column: 6, message: 'Unresolved placeholder: XxX' },
    ]);
  });

  it('reports only the outer marker when a word lies inside a bracketed or template marker', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 16)).toEqual([violation(16, 1, '[INSERT TODO items]')]);
    expect(atLine(violations, 17)).toEqual([violation(17, 1, '{{TODO}}')]);
  });

  it('does not report lowercase words without a colon, placeholder with a colon, or words inside longer tokens', () => {
    const { violations } = runFixture();
    for (const line of [18, 19, 20, 21, 22, 23, 24, 25]) {
      expect(atLine(violations, line)).toEqual([]);
    }
  });

  it('does not report an inserting form, an unclosed insertion, an empty template, or markers in code', () => {
    const { violations } = runFixture();
    for (const line of [26, 27, 28, 30, 32]) {
      expect(atLine(violations, line)).toEqual([]);
    }
  });

  it('reports only the fixture lines above', () => {
    const { violations } = runFixture();
    expect(violations.map((entry) => entry.line)).toEqual([
      3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17,
    ]);
  });

  it('reports a marker preceded by text at the column of its first character through a direct check', () => {
    expect(runRuleDirectly('see TODO\n')).toEqual([
      { line: 1, column: 5, message: 'Unresolved placeholder: TODO' },
    ]);
    expect(runRuleDirectly('see TODO\nnext line\n')).toEqual([
      { line: 1, column: 5, message: 'Unresolved placeholder: TODO' },
    ]);
  });

  it('reports a whole-token word inside a failed bracketed or template attempt once through a direct check', () => {
    expect(runRuleDirectly('[INSERT TODO items\n')).toEqual([
      { line: 1, column: 9, message: 'Unresolved placeholder: TODO' },
    ]);
    expect(runRuleDirectly('{{TODO}\n')).toEqual([
      { line: 1, column: 3, message: 'Unresolved placeholder: TODO' },
    ]);
  });

  it('reports a bare closing-bracket insertion and an uppercase placeholder before a colon through a direct check', () => {
    expect(runRuleDirectly('[INSERT]\n')).toEqual([
      { line: 1, column: 1, message: 'Unresolved placeholder: [INSERT]' },
    ]);
    expect(runRuleDirectly('PLACEHOLDER:\n')).toEqual([
      { line: 1, column: 1, message: 'Unresolved placeholder: PLACEHOLDER' },
    ]);
  });

  it('reports a marker containing a code span as written through a direct check', () => {
    expect(runRuleDirectly('[INSERT `name`]\n')).toEqual([
      { line: 1, column: 1, message: 'Unresolved placeholder: [INSERT `name`]' },
    ]);
    expect(runRuleDirectly('{{`name`}}\n')).toEqual([
      { line: 1, column: 1, message: 'Unresolved placeholder: {{`name`}}' },
    ]);
    expect(runRuleDirectly('[INSERT `]` name]\n')).toEqual([
      { line: 1, column: 1, message: 'Unresolved placeholder: [INSERT `]` name]' },
    ]);
  });

  it('does not report a lowercase insertion or a lowercase word without a colon through a direct check', () => {
    expect(runRuleDirectly('[insert name] a todo list\n')).toEqual([]);
  });
});
