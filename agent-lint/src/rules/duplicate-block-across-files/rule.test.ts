import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ruleRegistry } from '../../rule-registry.js';
import type { LintFile, RuleOptions, WholeRunReport } from '../../rule.js';
import { runCli } from '../../run-cli.js';
import type { CliIo } from '../../run-cli.js';
import { duplicateBlockAcrossFiles } from './rule.js';

const fixtureDir = path.resolve(import.meta.dirname, 'fixtures');
const explanation = 'Guidance duplicated across files should be extracted into shared guidance.';
const extractionInstruction =
  'Extract the common guidance to a shared guidance file, replace each occurrence with a reference a standalone task execution will follow (the existing "execute X in full" pattern), and preserve sentences unique to each variant rather than blind-replacing.';
const blockText =
  'Always run the full test suite, the type checker, and the linter before pushing a change that edits shared guidance, so reviewers can focus on the behavior being changed rather than on unrelated failures in distant files or stale generated output left behind by earlier changes to the same shared guidance today.';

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

function runCheckAll(files: LintFile[], options?: RuleOptions): WholeRunFinding[] {
  const reports: WholeRunFinding[] = [];
  const checkAll = duplicateBlockAcrossFiles.checkAll;
  if (checkAll === undefined) {
    throw new Error('duplicate-block-across-files must implement checkAll');
  }
  const report: WholeRunReport = (filePath, line, column, message) => {
    reports.push({ file: filePath, line, column, message });
  };
  checkAll(files, report, options);
  return reports;
}

function validateOptionsOfRule(options: RuleOptions): string | undefined {
  const validateOptions = duplicateBlockAcrossFiles.validateOptions;
  if (validateOptions === undefined) {
    throw new Error('duplicate-block-across-files must implement validateOptions');
  }
  return validateOptions(options);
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
    expect(runCheckAll(files, { minimum_words: 30 })).toEqual([{ file: 'c1.md', line: 1, column: 1, message }]);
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
    expect(runCheckAll(files, { minimum_files: 2, minimum_words: 30 })).toEqual([{ file: 'a1.md', line: 1, column: 1, message }]);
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
    const reports = runCheckAll(files, { minimum_files: 2, minimum_words: 30 });
    expect(reports.map((report) => report.file)).toEqual(['y1.md', 'x1.md']);
    expect(reports[0]?.message).toContain('Representative at y1.md:1:');
    expect(reports[1]?.message).toContain('Representative at x1.md:1:');
  });

  it('reports nothing for a block repeated only within one file', () => {
    const words = seg('w', 32);
    const text = `${textOf(words)}\n\n${textOf(words)}\n`;
    expect(runCheckAll([lintFile('only.md', text)], { minimum_words: 30 })).toEqual([]);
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
    expect(runCheckAll(files, { minimum_files: 2, minimum_words: 30 })).toEqual([{ file: 'first.md', line: 1, column: 1, message }]);
  });

  it('reports nothing for a one-file run', () => {
    expect(runCheckAll([lintFile('only.md', `${textOf(seg('w', 32))}\n`)], { minimum_words: 30 })).toEqual([]);
  });

  it('reports nothing for an identical block under the default 50 words in two files', () => {
    const words = seg('w', 49);
    expect(
      runCheckAll(
        filesWithBlocks([
          ['a.md', words],
          ['b.md', words],
        ]),
        { minimum_files: 2 },
      ),
    ).toEqual([]);
  });

  it('reports nothing by default for a block in two files and reports it in three files', () => {
    const words = seg('w', 52);
    const twoFiles = filesWithBlocks([
      ['a.md', words],
      ['b.md', words],
    ]);
    expect(runCheckAll(twoFiles)).toEqual([]);
    const threeFiles = filesWithBlocks([
      ['a.md', words],
      ['b.md', words],
      ['c.md', words],
    ]);
    const reports = runCheckAll(threeFiles);
    expect(reports).toHaveLength(1);
    expect(reports[0]?.file).toBe('a.md');
    expect(reports[0]?.message).toContain('Near-duplicate guidance block in 3 files (3 occurrences)');
  });

  it('reports nothing for three files when minimum_files is 4', () => {
    const words = seg('w', 52);
    const files = filesWithBlocks([
      ['a.md', words],
      ['b.md', words],
      ['c.md', words],
    ]);
    expect(runCheckAll(files, { minimum_files: 4 })).toEqual([]);
  });

  it.each([0, 1, -1, 2.5, '3'] as const)('rejects minimum_files value %j in validateOptions', (value) => {
    const validateOptions = duplicateBlockAcrossFiles.validateOptions;
    if (validateOptions === undefined) {
      throw new Error('duplicate-block-across-files must implement validateOptions');
    }
    expect(validateOptions({ minimum_files: value })).toBe('minimum_files must be an integer of at least 2');
  });

  it('accepts each option at its boundary and default and rejects unknown options in validateOptions', () => {
    expect(validateOptionsOfRule({})).toBeUndefined();
    expect(validateOptionsOfRule({ minimum_files: 2 })).toBeUndefined();
    expect(validateOptionsOfRule({ minimum_files: 3 })).toBeUndefined();
    expect(validateOptionsOfRule({ minimum_words: 3 })).toBeUndefined();
    expect(validateOptionsOfRule({ minimum_words: 50 })).toBeUndefined();
    expect(validateOptionsOfRule({ minimum_shared_trigrams: 1 })).toBeUndefined();
    expect(validateOptionsOfRule({ minimum_shared_trigrams: 10 })).toBeUndefined();
    expect(validateOptionsOfRule({ merge_threshold: 1 })).toBeUndefined();
    expect(validateOptionsOfRule({ merge_threshold: 0.55 })).toBeUndefined();
    expect(validateOptionsOfRule({ merge_threshold: 0, related_threshold: 0 })).toBeUndefined();
    expect(validateOptionsOfRule({ related_threshold: 0 })).toBeUndefined();
    expect(validateOptionsOfRule({ related_threshold: 1, merge_threshold: 1 })).toBeUndefined();
    expect(validateOptionsOfRule({ minimum_word: 30 })).toBe('unknown option "minimum_word"');
  });

  it.each([0, 2, -1, 2.5, '30'] as const)('rejects minimum_words value %j in validateOptions', (value) => {
    expect(validateOptionsOfRule({ minimum_words: value })).toBe('minimum_words must be an integer of at least 3');
  });

  it.each([0, -1, 1.5, '10'] as const)('rejects minimum_shared_trigrams value %j in validateOptions', (value) => {
    expect(validateOptionsOfRule({ minimum_shared_trigrams: value })).toBe(
      'minimum_shared_trigrams must be an integer of at least 1',
    );
  });

  it.each([-0.1, 1.1, '0.55'] as const)('rejects merge_threshold value %j in validateOptions', (value) => {
    expect(validateOptionsOfRule({ merge_threshold: value })).toBe('merge_threshold must be a number between 0 and 1');
  });

  it.each([-0.1, 1.1, '0.35'] as const)('rejects related_threshold value %j in validateOptions', (value) => {
    expect(validateOptionsOfRule({ related_threshold: value })).toBe(
      'related_threshold must be a number between 0 and 1',
    );
  });

  it('rejects NaN and infinite thresholds in validateOptions', () => {
    expect(validateOptionsOfRule({ merge_threshold: Number.NaN })).toBe(
      'merge_threshold must be a number between 0 and 1',
    );
    expect(validateOptionsOfRule({ related_threshold: Number.POSITIVE_INFINITY })).toBe(
      'related_threshold must be a number between 0 and 1',
    );
  });

  it('rejects a related_threshold above the effective merge_threshold in validateOptions', () => {
    expect(validateOptionsOfRule({ merge_threshold: 0.4, related_threshold: 0.5 })).toBe(
      'related_threshold must not exceed merge_threshold',
    );
    expect(validateOptionsOfRule({ merge_threshold: 0.3 })).toBe('related_threshold must not exceed merge_threshold');
    expect(validateOptionsOfRule({ related_threshold: 0.6 })).toBe('related_threshold must not exceed merge_threshold');
    expect(validateOptionsOfRule({ merge_threshold: 0.5, related_threshold: 0.5 })).toBeUndefined();
  });

  it('exits 2 with a config error when the configuration sets minimum_files to 1', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'agent-lint-duplicate-block-'));
    try {
      writeFileSync(path.join(dir, 'main.md'), `${textOf(seg('w', 32))}\n`);
      writeFileSync(path.join(dir, 'other.md'), `${textOf(seg('w', 32))}\n`);
      writeFileSync(
        path.join(dir, 'agent-lint.config.json'),
        JSON.stringify({
          files: ['main.md', 'other.md'],
          rules: { 'duplicate-block-across-files': { severity: 'warn', minimum_files: 1 } },
        }),
      );
      const out: string[] = [];
      const err: string[] = [];
      const io: CliIo = {
        readFile: (absolutePath) => readFileSync(absolutePath, 'utf8'),
        writeOut: (line) => out.push(line),
        writeErr: (line) => err.push(line),
      };
      const code = runCli(['--config', 'agent-lint.config.json'], dir, ruleRegistry, io);
      expect(code).toBe(2);
      expect(out).toEqual([]);
      expect(err).toEqual([
        `${JSON.stringify({
          error: 'config',
          message: 'invalid option for rule "duplicate-block-across-files": minimum_files must be an integer of at least 2',
        })}\n`,
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('exits 2 with a config error when the configuration gives the rule a bare severity', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'agent-lint-duplicate-block-'));
    try {
      writeFileSync(path.join(dir, 'main.md'), `${textOf(seg('w', 32))}\n`);
      writeFileSync(path.join(dir, 'other.md'), `${textOf(seg('w', 32))}\n`);
      writeFileSync(
        path.join(dir, 'agent-lint.config.json'),
        JSON.stringify({
          files: ['main.md', 'other.md'],
          rules: { 'duplicate-block-across-files': 'warn' },
        }),
      );
      const out: string[] = [];
      const err: string[] = [];
      const io: CliIo = {
        readFile: (absolutePath) => readFileSync(absolutePath, 'utf8'),
        writeOut: (line) => out.push(line),
        writeErr: (line) => err.push(line),
      };
      const code = runCli(['--config', 'agent-lint.config.json'], dir, ruleRegistry, io);
      expect(code).toBe(2);
      expect(out).toEqual([]);
      expect(err).toEqual([
        `${JSON.stringify({
          error: 'config',
          message:
            'rule "duplicate-block-across-files" must be configured as an object with a "severity" key, not a bare severity',
        })}\n`,
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('honours minimum_words in checkAll at non-default values', () => {
    const words49 = seg('w', 49);
    const files49 = filesWithBlocks([
      ['a.md', words49],
      ['b.md', words49],
    ]);
    expect(runCheckAll(files49, { minimum_files: 2, minimum_words: 50 })).toEqual([]);
    const reports = runCheckAll(files49, { minimum_files: 2, minimum_words: 49 });
    expect(reports).toHaveLength(1);
    expect(reports[0]?.file).toBe('a.md');
    expect(reports[0]?.message).toContain('Near-duplicate guidance block in 2 files (2 occurrences)');
    const words52 = seg('w', 52);
    const files52 = filesWithBlocks([
      ['a.md', words52],
      ['b.md', words52],
    ]);
    expect(runCheckAll(files52, { minimum_files: 2, minimum_words: 53 })).toEqual([]);
  });

  it('honours minimum_shared_trigrams in checkAll for the cyclic pair scoring 1.0', () => {
    const pattern = seg('p', 9);
    const cyclic = (offset: number): string[] =>
      Array.from({ length: 32 }, (_, index) => pattern[(index + offset) % 9] ?? '');
    const files = filesWithBlocks([
      ['a1.md', cyclic(0)],
      ['a2.md', cyclic(0)],
      ['b1.md', cyclic(1)],
    ]);
    const gated = runCheckAll(files, { minimum_files: 2, minimum_words: 30 });
    expect(gated).toHaveLength(1);
    expect(gated[0]?.message).toContain('Near-duplicate guidance block in 2 files (2 occurrences)');
    expect(gated[0]?.message).not.toContain('Possibly related');
    const merged = runCheckAll(files, { minimum_files: 2, minimum_words: 30, minimum_shared_trigrams: 9 });
    expect(merged).toHaveLength(1);
    expect(merged[0]?.message).toContain('Near-duplicate guidance block in 3 files (3 occurrences)');
    expect(merged[0]?.message).toContain('b1.md:1 (similarity 1.00)');
  });

  it('honours merge_threshold in checkAll by demoting a 0.55 pair to possibly related', () => {
    const shared = seg('sh', 24);
    const first = concat(shared, seg('fa', 18));
    const second = concat(shared, seg('fb', 18));
    const files = filesWithBlocks([
      ['a1.md', first],
      ['a2.md', first],
      ['b1.md', second],
    ]);
    const merged = runCheckAll(files, { minimum_files: 2, minimum_words: 30 });
    expect(merged).toHaveLength(1);
    expect(merged[0]?.message).toContain('Near-duplicate guidance block in 3 files (3 occurrences)');
    const demoted = runCheckAll(files, { minimum_files: 2, minimum_words: 30, merge_threshold: 0.56 });
    expect(demoted).toHaveLength(1);
    expect(demoted[0]?.message).toContain('Near-duplicate guidance block in 2 files (2 occurrences)');
    expect(demoted[0]?.message).toContain('Possibly related: b1.md:1 (similarity 0.55)');
  });

  it('honours related_threshold in checkAll by dropping a 0.35 pair from the band', () => {
    const shared = seg('sh', 16);
    const main = concat(shared, seg('fa', 26));
    const band = concat(shared, seg('fb', 26));
    const files = filesWithBlocks([
      ['a1.md', main],
      ['a2.md', main],
      ['b1.md', band],
    ]);
    const listed = runCheckAll(files, { minimum_files: 2, minimum_words: 30 });
    expect(listed).toHaveLength(1);
    expect(listed[0]?.message).toContain('Possibly related: b1.md:1 (similarity 0.35)');
    const unlisted = runCheckAll(files, { minimum_files: 2, minimum_words: 30, related_threshold: 0.36 });
    expect(unlisted).toHaveLength(1);
    expect(unlisted[0]?.message).toContain('Near-duplicate guidance block in 2 files (2 occurrences)');
    expect(unlisted[0]?.message).not.toContain('Possibly related');
  });

  it('exits 2 with a config error when the configuration sets merge_threshold to 2', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'agent-lint-duplicate-block-'));
    try {
      writeFileSync(path.join(dir, 'main.md'), `${textOf(seg('w', 32))}\n`);
      writeFileSync(path.join(dir, 'other.md'), `${textOf(seg('w', 32))}\n`);
      writeFileSync(
        path.join(dir, 'agent-lint.config.json'),
        JSON.stringify({
          files: ['main.md', 'other.md'],
          rules: { 'duplicate-block-across-files': { severity: 'warn', merge_threshold: 2 } },
        }),
      );
      const out: string[] = [];
      const err: string[] = [];
      const io: CliIo = {
        readFile: (absolutePath) => readFileSync(absolutePath, 'utf8'),
        writeOut: (line) => out.push(line),
        writeErr: (line) => err.push(line),
      };
      const code = runCli(['--config', 'agent-lint.config.json'], dir, ruleRegistry, io);
      expect(code).toBe(2);
      expect(out).toEqual([]);
      expect(err).toEqual([
        `${JSON.stringify({
          error: 'config',
          message:
            'invalid option for rule "duplicate-block-across-files": merge_threshold must be a number between 0 and 1',
        })}\n`,
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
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
