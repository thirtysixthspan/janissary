import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ruleRegistry } from '../../rule-registry.js';
import type { LintFile } from '../../rule.js';
import { runCli } from '../../run-cli.js';
import type { CliIo } from '../../run-cli.js';
import { missingPackageScript } from './rule.js';

const fixtureDir = path.resolve(import.meta.dirname, 'fixtures');
const explanation = 'An npm script named in an instruction file must exist in package.json';

interface Violation {
  ruleId: string;
  explanation: string;
  file: string;
  line: number;
  column: number;
  severity: string;
  message: string;
}

interface DirectReport {
  line: number;
  column: number;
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
  return { ruleId: 'missing-package-script', explanation, file, line, column, severity: 'error', message };
}

function atLine(violations: Violation[], file: string, line: number): Violation[] {
  return violations.filter((entry) => entry.file === file && entry.line === line);
}

function directReports(manifest: string | null): DirectReport[] {
  const configDir = mkdtempSync(path.join(tmpdir(), 'agent-lint-missing-package-script-'));
  try {
    if (manifest !== null) {
      writeFileSync(path.join(configDir, 'package.json'), manifest);
    }
    const file: LintFile = {
      path: 'main.md',
      absolutePath: path.join(configDir, 'main.md'),
      text: '`npm run build`\n',
      configDir,
    };
    const reports: DirectReport[] = [];
    missingPackageScript.check(file, (line, column, message) => {
      reports.push({ line, column, message });
    });
    return reports;
  } finally {
    rmSync(configDir, { recursive: true, force: true });
  }
}

describe('missing-package-script rule', () => {
  it('reports a missing run target once at the name column with the seven NDJSON fields', () => {
    const { code, violations, err } = runFixture();
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(atLine(violations, 'main.md', 3)).toEqual([
      violation('main.md', 3, 10, 'Package script not found: check:diffs'),
    ]);
  });

  it('reports the same missing name twice on one line in text order', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 4)).toEqual([
      violation('main.md', 4, 10, 'Package script not found: missing-twice'),
      violation('main.md', 4, 38, 'Package script not found: missing-twice'),
    ]);
  });

  it('reports a missing run-script target', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 5)).toEqual([
      violation('main.md', 5, 17, 'Package script not found: missing-long'),
    ]);
  });

  it('reports a missing target inside a fenced code block', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 7)).toEqual([
      violation('main.md', 7, 9, 'Package script not found: missing-fenced'),
    ]);
  });

  it('reports a missing npm start shorthand while npm test passes', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 9)).toEqual([
      violation('main.md', 9, 6, 'Package script not found: start'),
    ]);
    expect(atLine(violations, 'main.md', 10)).toEqual([]);
  });

  it('reports a case-mismatched name against a differently-cased script', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 11)).toEqual([
      violation('main.md', 11, 10, 'Package script not found: Build'),
    ]);
  });

  it('passes an existing target in prose, in an inline code span, and in a fence', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 12)).toEqual([]);
    expect(atLine(violations, 'main.md', 13)).toEqual([]);
    expect(atLine(violations, 'main.md', 15)).toEqual([]);
  });

  it('reports nothing for npm run env and npm ci', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 17)).toEqual([]);
    expect(atLine(violations, 'main.md', 18)).toEqual([]);
  });

  it('passes a --prefix target defined only in the nested manifest in both spellings', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 19)).toEqual([]);
    expect(atLine(violations, 'main.md', 20)).toEqual([]);
  });

  it('reports a --prefix target defined only in the root manifest in both spellings', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 21)).toEqual([
      violation('main.md', 21, 30, 'Package script not found: build'),
    ]);
    expect(atLine(violations, 'main.md', 22)).toEqual([
      violation('main.md', 22, 30, 'Package script not found: build'),
    ]);
  });

  it('reports a plain target defined only in the nested manifest', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 23)).toEqual([
      violation('main.md', 23, 10, 'Package script not found: typecheck'),
    ]);
  });

  it('reports the same missing name in a second file in the same run', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'other.md', 3)).toEqual([
      violation('other.md', 3, 10, 'Package script not found: check:diffs'),
    ]);
  });

  it('reports nothing for a missing manifest when calling check directly', () => {
    expect(directReports(null)).toEqual([]);
  });

  it('reports nothing for an unparseable manifest when calling check directly', () => {
    expect(directReports('{ not json')).toEqual([]);
  });

  it('reports nothing for a top-level-non-object manifest when calling check directly', () => {
    expect(directReports('[]')).toEqual([]);
  });

  it('reports a matched name when the manifest object has no scripts key', () => {
    expect(directReports('{}')).toEqual([
      { line: 1, column: 10, message: 'Package script not found: build' },
    ]);
  });

  it('reports a matched name when scripts is a string in the manifest', () => {
    expect(directReports('{"scripts":"build"}')).toEqual([
      { line: 1, column: 10, message: 'Package script not found: build' },
    ]);
  });

  it('is a config error with exit 2 and no findings for an unknown option', () => {
    const { code, violations, out, err } = runFixture('unknown-option.json');
    expect(code).toBe(2);
    expect(out).toEqual([]);
    expect(violations).toEqual([]);
    expect(err).toEqual([
      '{"error":"config","message":"invalid option for rule \\"missing-package-script\\": unknown option \\"bogus\\""}\n',
    ]);
  });
});
