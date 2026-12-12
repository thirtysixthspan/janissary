import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ruleRegistry } from '../rule-registry.js';
import type { LintFile } from '../rule.js';
import { runCli } from '../run-cli.js';
import type { CliIo } from '../run-cli.js';
import { brokenRelativeLink } from './broken-relative-link.js';

const fixtureDir = path.resolve(import.meta.dirname, '..', '..', 'test-fixtures', 'broken-relative-link');
const explanation = 'A relative Markdown link must point at a file or directory that exists.';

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

function violation(
  file: string,
  line: number,
  column: number,
  message: string,
  severity = 'error',
): Violation {
  return { ruleId: 'broken-relative-link', explanation, file, line, column, severity, message };
}

function atLine(violations: Violation[], file: string, line: number): Violation[] {
  return violations.filter((entry) => entry.file === file && entry.line === line);
}

function runRuleDirectly(text: string) {
  const reports: { line: number; column: number; message: string }[] = [];
  const file: LintFile = {
    path: 'main.md',
    absolutePath: path.join(fixtureDir, 'main.md'),
    text,
    configDir: fixtureDir,
  };
  brokenRelativeLink.check(file, (line, column, message) => {
    reports.push({ line, column, message });
  });
  return reports;
}

describe('broken-relative-link rule', () => {
  it('reports a missing inline link exactly once with the seven NDJSON fields', () => {
    const { code, violations, err } = runFixture();
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(atLine(violations, 'main.md', 3)).toEqual([
      violation('main.md', 3, 1, 'Link target not found: missing.md'),
    ]);
  });

  it('reports a missing image and a missing reference definition with the same message shape', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 4)).toEqual([
      violation('main.md', 4, 2, 'Link target not found: missing-image.png'),
    ]);
    expect(atLine(violations, 'main.md', 5)).toEqual([
      violation('main.md', 5, 1, 'Link target not found: missing-ref.md'),
    ]);
  });

  it('passes an existing file and an existing directory with and without a trailing slash', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 6)).toEqual([]);
    expect(atLine(violations, 'main.md', 7)).toEqual([]);
    expect(atLine(violations, 'main.md', 8)).toEqual([]);
  });

  it('reports both case-differing segments from a subdirectory file', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'sub/page.md', 3)).toEqual([
      violation(
        'sub/page.md',
        3,
        1,
        'Link target not found: ../docs/readme.md (case differs from ../Docs/ReadMe.md)',
      ),
    ]);
  });

  it('skips destinations containing each placeholder form', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 9)).toEqual([]);
    expect(atLine(violations, 'main.md', 10)).toEqual([]);
    expect(atLine(violations, 'main.md', 11)).toEqual([]);
  });

  it('skips links in code but still checks a link whose text is a code span', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 13)).toEqual([]);
    expect(atLine(violations, 'main.md', 15)).toEqual([]);
    expect(atLine(violations, 'main.md', 16)).toEqual([
      violation('main.md', 16, 1, 'Link target not found: missing-code-text.md'),
    ]);
  });

  it('skips scheme, protocol-relative and fragment destinations', () => {
    const { violations } = runFixture();
    for (const line of [17, 18, 19, 20, 21]) {
      expect(atLine(violations, 'main.md', line)).toEqual([]);
    }
  });

  it('strips query and fragment for existing files and preserves the fragment in a missing report', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 22)).toEqual([]);
    expect(atLine(violations, 'main.md', 23)).toEqual([]);
    expect(atLine(violations, 'main.md', 24)).toEqual([
      violation('main.md', 24, 1, 'Link target not found: missing-frag.md#section'),
    ]);
  });

  it('decodes a percent-encoded destination and falls back to the raw path when decoding throws', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 25)).toEqual([]);
    expect(atLine(violations, 'main.md', 26)).toEqual([
      violation('main.md', 26, 1, 'Link target not found: missing%zz.md'),
    ]);
  });

  it('resolves a leading-slash destination from the config directory', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'sub/page.md', 4)).toEqual([]);
    expect(atLine(violations, 'sub/page.md', 5)).toEqual([
      violation('sub/page.md', 5, 1, 'Link target not found: /missing-root.md'),
    ]);
  });

  it('reports a destination escaping the config directory with the plain message and no case hint', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 29)).toEqual([
      violation('main.md', 29, 1, 'Link target not found: ../outside-the-config.md'),
    ]);
  });

  it('produces no violation for an empty or query-only destination', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 27)).toEqual([]);
    expect(atLine(violations, 'main.md', 28)).toEqual([]);
  });

  it('reports with warn severity and exit 0, and reports nothing when off', () => {
    const warn = runFixture('warn.json');
    expect(warn.code).toBe(0);
    expect(warn.err).toEqual([]);
    expect(warn.violations.length).toBeGreaterThan(0);
    expect(warn.violations.every((entry) => entry.severity === 'warn')).toBe(true);
    expect(atLine(warn.violations, 'main.md', 3)).toEqual([
      violation('main.md', 3, 1, 'Link target not found: missing.md', 'warn'),
    ]);

    const off = runFixture('off.json');
    expect(off.code).toBe(0);
    expect(off.out).toEqual([]);
    expect(off.err).toEqual([]);
  });

  it('resolves backslash-escaped parentheses and percent-encoded reserved characters to existing files', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 30)).toEqual([]);
    expect(atLine(violations, 'main.md', 31)).toEqual([]);
    expect(atLine(violations, 'main.md', 32)).toEqual([]);
  });

  it('reports a missing backslash-escaped destination with its raw spelling', () => {
    const { violations } = runFixture();
    expect(atLine(violations, 'main.md', 33)).toEqual([
      violation('main.md', 33, 1, 'Link target not found: missing\\(gone\\).md'),
    ]);
  });

  it('checks a trailing lone backslash at end of file as written instead of dropping it', () => {
    expect(runRuleDirectly('[ref]: existing.md\\')).toEqual([
      { line: 1, column: 1, message: 'Link target not found: existing.md\\' },
    ]);
  });

  it('collapses a doubled trailing backslash to one literal backslash in the checked path', () => {
    expect(runRuleDirectly('[ref]: existing.md\\\\')).toEqual([
      { line: 1, column: 1, message: 'Link target not found: existing.md\\\\' },
    ]);
  });
});
