import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ruleRegistry } from '../../rule-registry.js';
import { runCli } from '../../run-cli.js';
import type { CliIo } from '../../run-cli.js';

const fixtureDir = path.resolve(import.meta.dirname, 'fixtures');
const explanation = 'A file referenced in backticks or by an execute or read instruction must exist.';

interface Violation {
  ruleId: string;
  explanation: string;
  file: string;
  line: number;
  column: number;
  severity: string;
  message: string;
}

function runFixture(config = 'agent-lint.config.json') {
  const out: string[] = [];
  const err: string[] = [];
  const io: CliIo = {
    readFile: (absolutePath) => readFileSync(absolutePath, 'utf8'),
    writeOut: (line) => out.push(line),
    writeErr: (line) => err.push(line),
  };
  const code = runCli(['--config', config], fixtureDir, ruleRegistry, io);
  const violations = out.map((line) => JSON.parse(line) as Violation);
  return { code, violations, out, err };
}

function violation(file: string, line: number, column: number, message: string): Violation {
  return { ruleId: 'missing-task-reference', explanation, file, line, column, severity: 'error', message };
}

function atLine(violations: Violation[], file: string, line: number): Violation[] {
  return violations.filter((entry) => entry.file === file && entry.line === line);
}

describe('missing-task-reference rule', () => {
  beforeEach(() => {
    vi.stubEnv('janissary', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('reports a missing span path once with the seven NDJSON fields', () => {
    const { code, violations, err } = runFixture();
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(atLine(violations, 'main.md', 3)).toEqual([
      violation('main.md', 3, 2, 'Referenced file not found: missing/span.md'),
    ]);
  });

  it('reports a missing bare prose path', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 4)).toEqual([
      violation('main.md', 4, 5, 'Referenced file not found: missing/bare.md'),
    ]);
  });

  it('reports a missing execute argument', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 5)).toEqual([
      violation('main.md', 5, 10, 'Referenced file not found: missing/execute.md'),
    ]);
  });

  it('passes a span carrying trailing arguments when the path exists', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 6)).toEqual([]);
  });

  it('passes tokens followed by a line suffix and by a fragment when the target exists', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 7)).toEqual([]);
  });

  it('reports tokens followed by a line suffix and by a fragment without the suffix when missing', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 8)).toEqual([
      violation('main.md', 8, 2, 'Referenced file not found: missing/suffixed.md'),
    ]);
    expect(atLine(violations, 'main.md', 9)).toEqual([
      violation('main.md', 9, 2, 'Referenced file not found: missing/frag.md'),
    ]);
  });

  it('reports the same missing path twice in text order', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 10)).toEqual([
      violation('main.md', 10, 2, 'Referenced file not found: missing/twice.md'),
      violation('main.md', 10, 25, 'Referenced file not found: missing/twice.md'),
    ]);
  });

  it('reports a backticked path in a link text without reporting the link destination', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 11)).toEqual([
      violation('main.md', 11, 3, 'Referenced file not found: missing/link-text.md'),
    ]);
  });

  it('passes a $janissary/ path present under the config directory', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 12)).toEqual([]);
  });

  it('reports a $janissary/ path missing under the config directory with the full token', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 13)).toEqual([
      violation('main.md', 13, 2, 'Referenced file not found: $janissary/missing/janissary.md'),
    ]);
  });

  it('reports a case-only mismatch with the plain message and no suffix', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 14)).toEqual([
      violation('main.md', 14, 2, 'Referenced file not found: docs/readme.md'),
    ]);
  });

  it('reports a path resolving outside the config directory with the plain message', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 15)).toEqual([
      violation('main.md', 15, 2, 'Referenced file not found: ../outside-config.md'),
    ]);
  });

  it('does not report a path inside a fenced code block', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 17)).toEqual([]);
  });

  it('passes an existing config-relative path referenced from a nested file', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'sub/page.md', 3)).toEqual([]);
  });

  it('passes a ./ sibling of the containing file', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'sub/page.md', 4)).toEqual([]);
  });

  it('passes a ../ path that re-enters the config directory', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'sub/page.md', 5)).toEqual([]);
  });

  it('passes a leading-/ path that exists relative to the config directory from a nested file', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'sub/page.md', 6)).toEqual([]);
  });

  it('reports a leading-/ path present only relative to the containing file directory', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'sub/page.md', 7)).toEqual([
      violation('sub/page.md', 7, 2, 'Referenced file not found: /sibling.md'),
    ]);
  });

  it('is a config error with exit 2 and no findings for an unknown option', () => {
    const { code, violations, out, err } = runFixture('unknown-option.json');
    expect(code).toBe(2);
    expect(out).toEqual([]);
    expect(violations).toEqual([]);
    expect(err).toEqual([
      '{"error":"config","message":"invalid option for rule \\"missing-task-reference\\": unknown option \\"bogus\\""}\n',
    ]);
  });
});
