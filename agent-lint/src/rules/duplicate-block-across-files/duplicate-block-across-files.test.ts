import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ruleRegistry } from '../../rule-registry.js';
import type { LintFile, WholeRunReport } from '../../rule.js';
import { runCli } from '../../run-cli.js';
import type { CliIo } from '../../run-cli.js';
import { duplicateBlockAcrossFiles } from './duplicate-block-across-files.js';

const fixtureDir = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'test-fixtures',
  'duplicate-block-across-files',
);
const explanation = 'Guidance duplicated across files should be extracted into shared guidance.';
const extractionInstruction =
  'Extract the common guidance to a shared guidance file, replace each occurrence with a reference a standalone task execution will follow (the existing "execute X in full" pattern), and preserve sentences unique to each variant rather than blind-replacing.';
const blockText =
  'Always run the full test suite, the type checker, and the linter before pushing a change that edits shared guidance, so reviewers can focus on the behavior being changed rather than on unrelated failures in distant files or stale generated output left behind today.';

interface Violation {
  ruleId: string;
  explanation: string;
  file: string;
  line: number;
  column: number;
  severity: string;
  message: string;
}

interface WholeRunFinding {
  file: string;
  line: number;
  column: number;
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
    ruleId: 'duplicate-block-across-files',
    explanation,
    file,
    line,
    column,
    severity: 'warn',
    message,
  };
}

function lintFile(pathname: string, text: string): LintFile {
  return {
    path: pathname,
    absolutePath: path.join(fixtureDir, pathname),
    text,
    configDir: fixtureDir,
  };
}

function runCheckAll(files: LintFile[]): WholeRunFinding[] {
  const reports: WholeRunFinding[] = [];
  const checkAll = duplicateBlockAcrossFiles.checkAll;
  if (checkAll === undefined) {
    throw new Error('duplicate-block-across-files must implement checkAll');
  }
  const report: WholeRunReport = (filePath, line, column, message) => {
    reports.push({ file: filePath, line, column, message });
  };
  checkAll(files, report);
  return reports;
}

function seg(prefix: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => `${prefix}${index}`);
}

function concat(...parts: string[][]): string[] {
  return parts.flat();
}

function textOf(words: string[]): string {
  return words.join(' ');
}

function filesWithBlocks(entries: ReadonlyArray<readonly [string, string[]]>): LintFile[] {
  return entries.map(([pathname, words]) => lintFile(pathname, `${textOf(words)}\n`));
}

describe('duplicate-block-across-files rule', () => {
  it('has the verbatim id and explanation', () => {
    expect(duplicateBlockAcrossFiles.id).toBe('duplicate-block-across-files');
    expect(duplicateBlockAcrossFiles.explanation).toBe(explanation);
  });

  it('reports an exact block in two files once through the registry at warn with the seven NDJSON fields', () => {
    const message =
      `Near-duplicate guidance block in 2 files (2 occurrences). Representative at main.md:3: "${blockText}". ` +
      `Occurrences: main.md:3 (similarity 1.00), other.md:3 (similarity 1.00). ${extractionInstruction}`;
    const { code, violations, out, err } = runFixture();
    expect(code).toBe(0);
    expect(err).toEqual([]);
    expect(violations).toEqual([violation('main.md', 3, 3, message)]);
    expect(out[0]).toBe(`${JSON.stringify(violation('main.md', 3, 3, message))}\n`);
  });

  it('merges canonical, medium, short, and one-off variants into one warning listing every occurrence', () => {
    const shared = seg('sall', 36);
    const canonical = concat(shared, seg('ucan', 24));
    const medium = concat(shared, seg('umed', 12));
    const short = concat(shared, seg('ushort', 2));
    const oneOff = concat(shared, seg('uone', 12));
    const files = filesWithBlocks([
      ['c1.md', canonical],
      ['c2.md', canonical],
      ['c3.md', canonical],
      ['m1.md', medium],
      ['m2.md', medium],
      ['s1.md', short],
      ['o1.md', oneOff],
    ]);
    const message =
      `Near-duplicate guidance block in 7 files (7 occurrences). Representative at c1.md:1: "${textOf(canonical)}". ` +
      'Occurrences: c1.md:1 (similarity 1.00), c2.md:1 (similarity 1.00), c3.md:1 (similarity 1.00), ' +
      `m1.md:1 (similarity 0.74), m2.md:1 (similarity 0.74), s1.md:1 (similarity 0.94), o1.md:1 (similarity 0.74). ${extractionInstruction}`;
    expect(runCheckAll(files)).toEqual([{ file: 'c1.md', line: 1, column: 1, message }]);
  });

  it('lists a single-file variant in the band as possibly related without merging it', () => {
    const shared = seg('sh', 16);
    const main = concat(shared, seg('fa', 26));
    const band = concat(shared, seg('fb', 26));
    const files = [
      lintFile('a1.md', `${textOf(main)}\n`),
      lintFile('a2.md', `${textOf(main)}\n`),
      lintFile('b1.md', `# Heading\n\n${textOf(band)}\n`),
    ];
    const message =
      `Near-duplicate guidance block in 2 files (2 occurrences). Representative at a1.md:1: "${textOf(main)}". ` +
      `Occurrences: a1.md:1 (similarity 1.00), a2.md:1 (similarity 1.00). ` +
      `Possibly related: b1.md:3 (similarity 0.35). ${extractionInstruction}`;
    expect(runCheckAll(files)).toEqual([{ file: 'a1.md', line: 1, column: 1, message }]);
  });

  it('reports clusters in representative-occurrence order, overriding clustering creation order', () => {
    const xWords = seg('x', 32);
    const yWords = seg('y', 32);
    const files = filesWithBlocks([
      ['y1.md', yWords],
      ['x1.md', xWords],
      ['x2.md', xWords],
      ['x3.md', xWords],
      ['y2.md', yWords],
    ]);
    const reports = runCheckAll(files);
    expect(reports.map((report) => report.file)).toEqual(['y1.md', 'x1.md']);
    expect(reports[0]?.message).toContain('Representative at y1.md:1:');
    expect(reports[1]?.message).toContain('Representative at x1.md:1:');
  });

  it('reports nothing for a block repeated only within one file', () => {
    const words = seg('w', 32);
    const text = `${textOf(words)}\n\n${textOf(words)}\n`;
    expect(runCheckAll([lintFile('only.md', text)])).toEqual([]);
  });

  it('counts distinct files and total occurrences when one file repeats a block also in another file', () => {
    const words = seg('w', 32);
    const message =
      `Near-duplicate guidance block in 2 files (3 occurrences). Representative at first.md:1: "${textOf(words)}". ` +
      `Occurrences: first.md:1 (similarity 1.00), first.md:3 (similarity 1.00), second.md:1 (similarity 1.00). ${extractionInstruction}`;
    const files = [
      lintFile('first.md', `${textOf(words)}\n\n${textOf(words)}\n`),
      lintFile('second.md', `${textOf(words)}\n`),
    ];
    expect(runCheckAll(files)).toEqual([{ file: 'first.md', line: 1, column: 1, message }]);
  });

  it('reports nothing for a one-file run', () => {
    expect(runCheckAll([lintFile('only.md', `${textOf(seg('w', 32))}\n`)])).toEqual([]);
  });

  it('reports nothing for an identical block under 30 words in two files', () => {
    const words = seg('w', 29);
    expect(
      runCheckAll(
        filesWithBlocks([
          ['a.md', words],
          ['b.md', words],
        ]),
      ),
    ).toEqual([]);
  });

  it('per-file check reports nothing even for repeated block text', () => {
    const reports: WholeRunFinding[] = [];
    const words = seg('w', 32);
    const file = lintFile('only.md', `${textOf(words)}\n\n${textOf(words)}\n`);
    duplicateBlockAcrossFiles.check(file, (line, column, message) => {
      reports.push({ file: file.path, line, column, message });
    });
    expect(reports).toEqual([]);
  });
});
