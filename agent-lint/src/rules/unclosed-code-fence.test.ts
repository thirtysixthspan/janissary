import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ruleRegistry } from '../rule-registry.js';
import type { LintFile } from '../rule.js';
import { runCli } from '../run-cli.js';
import type { CliIo } from '../run-cli.js';
import { unclosedCodeFence } from './unclosed-code-fence.js';

const fixtureDir = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  'test-fixtures',
  'unclosed-code-fence',
);
const explanation = 'Every fenced code block must be closed.';
const message = 'Code fence is never closed; the rest of the file is treated as code';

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

function runRuleDirectly(text: string) {
  const reports: { line: number; column: number; message: string }[] = [];
  const file: LintFile = {
    path: 'main.md',
    absolutePath: path.join(fixtureDir, 'main.md'),
    text,
    configDir: fixtureDir,
  };
  unclosedCodeFence.check(file, (line, column, reportMessage) => {
    reports.push({ line, column, message: reportMessage });
  });
  return reports;
}

describe('unclosed-code-fence rule', () => {
  it('reports an unclosed indented fence once through the registry with the seven NDJSON fields', () => {
    const { code, violations, err } = runFixture();
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      {
        ruleId: 'unclosed-code-fence',
        explanation,
        file: 'main.md',
        line: 13,
        column: 4,
        severity: 'error',
        message,
      },
    ]);
  });

  it('reports an unclosed backtick fence at its first fence character', () => {
    expect(runRuleDirectly('# Title\n\n```\ncode\n')).toEqual([
      { line: 3, column: 1, message },
    ]);
  });

  it('reports an unclosed fence indented by three spaces past the indent', () => {
    expect(runRuleDirectly('   ~~~\ncode\n')).toEqual([{ line: 1, column: 4, message }]);
  });

  it('does not report closed fences', () => {
    expect(runRuleDirectly('```\ncode\n```\ntext\n')).toEqual([]);
    expect(runRuleDirectly('~~~\ncode\n~~~\ntext\n')).toEqual([]);
  });

  it('does not report a fence closed by a tab-trailed line', () => {
    expect(runRuleDirectly('```\ncode\n```\t\ntext\n')).toEqual([]);
  });

  it('does not report a three-backtick one-line code span', () => {
    expect(runRuleDirectly('```code```\ntext\n')).toEqual([]);
  });
});
