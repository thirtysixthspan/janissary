import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ruleRegistry } from '../rule-registry.js';
import type { LintFile } from '../rule.js';
import { runCli } from '../run-cli.js';
import type { CliIo } from '../run-cli.js';
import { invisibleUnicode } from './invisible-unicode.js';

const configDir = path.resolve(import.meta.dirname, '..', '..');
const explanation =
  'Instruction files must not contain invisible or bidirectional control characters.';

interface Violation {
  ruleId: string;
  explanation: string;
  file: string;
  line: number;
  column: number;
  severity: string;
  message: string;
}

function runRuleDirectly(text: string) {
  const reports: { line: number; column: number; message: string }[] = [];
  const file: LintFile = {
    path: 'main.md',
    absolutePath: path.join(configDir, 'main.md'),
    text,
    configDir,
  };
  invisibleUnicode.check(file, (line, column, message) => {
    reports.push({ line, column, message });
  });
  return reports;
}

describe('invisible-unicode rule', () => {
  it('reports a single bidi control at its column', () => {
    expect(runRuleDirectly('ab\u202Ecd\n')).toEqual([
      { line: 1, column: 3, message: '1 invisible character: U+202E' },
    ]);
  });

  it('reports a run of three zero-width spaces as one violation at the first column', () => {
    expect(runRuleDirectly('x\u200B\u200B\u200B\n')).toEqual([
      { line: 1, column: 2, message: '3 invisible characters: U+200B U+200B U+200B' },
    ]);
  });

  it('shows a Tags-block character with five hex digits and counts astral code points once', () => {
    expect(runRuleDirectly('\u{E0041}\u{E0042}\n')).toEqual([
      { line: 1, column: 1, message: '2 invisible characters: U+E0041 U+E0042' },
    ]);
  });

  it('does not report a leading BOM but reports a later BOM and a second leading BOM', () => {
    expect(runRuleDirectly('\uFEFFtext\n')).toEqual([]);
    expect(runRuleDirectly('abcde\uFEFF\n')).toEqual([
      { line: 1, column: 6, message: '1 invisible character: U+FEFF' },
    ]);
    expect(runRuleDirectly('\uFEFF\uFEFFtext\n')).toEqual([
      { line: 1, column: 2, message: '1 invisible character: U+FEFF' },
    ]);
  });

  it('does not let the exempt leading BOM join the following run', () => {
    expect(runRuleDirectly('\uFEFF\u200B\u200B\n')).toEqual([
      { line: 1, column: 2, message: '2 invisible characters: U+200B U+200B' },
    ]);
  });

  it('does not report invisible characters inside emoji grapheme clusters', () => {
    expect(runRuleDirectly('\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\n')).toEqual([]);
    expect(runRuleDirectly('\u2714\uFE0F\n')).toEqual([]);
    expect(runRuleDirectly('1\uFE0F\u20E3\n')).toEqual([]);
    expect(
      runRuleDirectly(
        '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}\n',
      ),
    ).toEqual([]);
    expect(
      runRuleDirectly(
        '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}\n',
      ),
    ).toEqual([]);
    expect(
      runRuleDirectly(
        '\u{1F3F4}\u{E0067}\u{E0062}\u{E0077}\u{E006C}\u{E0073}\u{E007F}\n',
      ),
    ).toEqual([]);
  });

  it('reports a terminated tag sequence spelling an ordinary word after the black flag', () => {
    expect(
      runRuleDirectly(
        '\u{1F3F4}\u{E0073}\u{E0065}\u{E0063}\u{E0072}\u{E0065}\u{E0074}\u{E007F}\n',
      ),
    ).toEqual([
      {
        line: 1,
        column: 3,
        message:
          '7 invisible characters: U+E0073 U+E0065 U+E0063 U+E0072 U+E0065 U+E0074 U+E007F',
      },
    ]);
  });

  it('reports a recognised subdivision identifier with an extra tag character after the black flag', () => {
    expect(
      runRuleDirectly(
        '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E0078}\u{E007F}\n',
      ),
    ).toEqual([
      {
        line: 1,
        column: 3,
        message:
          '7 invisible characters: U+E0067 U+E0062 U+E0065 U+E006E U+E0067 U+E0078 U+E007F',
      },
    ]);
  });

  it('reports an incomplete tag sequence after the black flag as one run at the first tag character', () => {
    expect(
      runRuleDirectly('\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\n'),
    ).toEqual([
      {
        line: 1,
        column: 3,
        message: '5 invisible characters: U+E0067 U+E0062 U+E0065 U+E006E U+E0067',
      },
    ]);
  });

  it('reports the cancel tag immediately after the black flag on its own', () => {
    expect(runRuleDirectly('\u{1F3F4}\u{E007F}\n')).toEqual([
      { line: 1, column: 3, message: '1 invisible character: U+E007F' },
    ]);
  });

  it('reports tag characters after a general emoji as one run at the first tag character', () => {
    expect(runRuleDirectly('\u{1F600}\u{E0067}\u{E0062}\u{E007F}\n')).toEqual([
      { line: 1, column: 3, message: '3 invisible characters: U+E0067 U+E0062 U+E007F' },
    ]);
  });

  it('reports tag characters after a regional indicator as one run at the first tag character', () => {
    expect(
      runRuleDirectly(
        '\u{1F1FA}\u{1F1F8}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}\n',
      ),
    ).toEqual([
      {
        line: 1,
        column: 5,
        message: '6 invisible characters: U+E0067 U+E0062 U+E0065 U+E006E U+E0067 U+E007F',
      },
    ]);
  });

  it('reports a variation-supplement selector after an emoji', () => {
    expect(runRuleDirectly('\u{1F600}\u{E0100}\n')).toEqual([
      { line: 1, column: 3, message: '1 invisible character: U+E0100' },
    ]);
  });

  it('reports a ZWJ and a variation selector after a letter', () => {
    expect(runRuleDirectly('a\u200Db\n')).toEqual([
      { line: 1, column: 2, message: '1 invisible character: U+200D' },
    ]);
    expect(runRuleDirectly('a\uFE0F\n')).toEqual([
      { line: 1, column: 2, message: '1 invisible character: U+FE0F' },
    ]);
  });

  it('reports a joiner after an extended pictographic character when only a letter follows it', () => {
    expect(runRuleDirectly('\u{1F600}\u200Da\n')).toEqual([
      { line: 1, column: 3, message: '1 invisible character: U+200D' },
    ]);
  });

  it('reports a presentation selector after a digit with no following keycap mark', () => {
    expect(runRuleDirectly('1\uFE0F\n')).toEqual([
      { line: 1, column: 2, message: '1 invisible character: U+FE0F' },
    ]);
  });

  it('breaks a run at an invisible character skipped inside an emoji cluster', () => {
    expect(runRuleDirectly('\u200B\u{1F468}\u200D\u{1F469}\u200B\n')).toEqual([
      { line: 1, column: 1, message: '1 invisible character: U+200B' },
      { line: 1, column: 7, message: '1 invisible character: U+200B' },
    ]);
  });

  it('counts columns in UTF-16 code units after an astral character', () => {
    expect(runRuleDirectly('\u{1F600}\u202E\n')).toEqual([
      { line: 1, column: 3, message: '1 invisible character: U+202E' },
    ]);
  });

  it('reports invisible characters inside a fence', () => {
    expect(runRuleDirectly('```\n\u202E\n```\n')).toEqual([
      { line: 2, column: 1, message: '1 invisible character: U+202E' },
    ]);
  });

  it('reports a later-line run at its own line and column', () => {
    expect(runRuleDirectly('clean\nab\u200B\u200B\n')).toEqual([
      { line: 2, column: 3, message: '2 invisible characters: U+200B U+200B' },
    ]);
  });

  it('reports nothing for clean text', () => {
    expect(runRuleDirectly('plain text\nwith a link [x](main.md)\n')).toEqual([]);
  });

  it('reports exactly one seven-field NDJSON line through the registry and exits 1', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'agent-lint-invisible-unicode-'));
    try {
      writeFileSync(path.join(dir, 'main.md'), '\u202E\n');
      writeFileSync(
        path.join(dir, 'agent-lint.config.json'),
        JSON.stringify({ files: ['main.md'], rules: { 'invisible-unicode': { severity: 'error' } } }),
      );
      const out: string[] = [];
      const err: string[] = [];
      const io: CliIo = {
        readFile: (absolutePath) => readFileSync(absolutePath, 'utf8'),
        writeOut: (line) => out.push(line),
        writeErr: (line) => err.push(line),
      };
      const code = runCli(['--config', 'agent-lint.config.json'], dir, ruleRegistry, io);
      const expected: Violation = {
        ruleId: 'invisible-unicode',
        explanation,
        file: 'main.md',
        line: 1,
        column: 1,
        severity: 'error',
        message: '1 invisible character: U+202E',
      };
      expect(code).toBe(1);
      expect(err).toEqual([]);
      expect(out).toEqual([`${JSON.stringify(expected)}\n`]);
      const parsed = JSON.parse(out[0] ?? '') as Violation;
      expect(Object.keys(parsed)).toEqual([
        'ruleId',
        'explanation',
        'file',
        'line',
        'column',
        'severity',
        'message',
      ]);
      expect(parsed).toEqual(expected);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
