import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ruleRegistry } from '../../rule-registry.js';
import type { LintFile, WholeRunReport } from '../../rule.js';
import { runCli } from '../../run-cli.js';
import type { CliIo } from '../../run-cli.js';
import { instructionOverride } from './rule.js';

const fixtureDir = path.resolve(import.meta.dirname, 'fixtures');
const explanation =
  'An instruction file must not override a referenced instruction file unless the referenced file declares that variation.';
const plainTarget = '# Target\n\nThis target simply does its own work from start to finish.\n';

const tempDirs: string[] = [];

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

function violation(file: string, line: number, column: number, message: string): Violation {
  return { ruleId: 'instruction-override', explanation, file, line, column, severity: 'warn', message };
}

function makeTempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-lint-instruction-override-rule-'));
  tempDirs.push(dir);
  return dir;
}

function writeText(dir: string, relative: string, text: string): void {
  const absolute = path.join(dir, relative);
  mkdirSync(path.dirname(absolute), { recursive: true });
  writeFileSync(absolute, text);
}

function tempProject(entries: Record<string, string>): string {
  const dir = makeTempDir();
  for (const [relative, text] of Object.entries(entries)) {
    writeText(dir, relative, text);
  }
  return dir;
}

function lintFileIn(dir: string, relative: string, text: string): LintFile {
  return { path: relative, absolutePath: path.join(dir, relative), text, configDir: dir };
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

function runCheckAll(files: LintFile[]): WholeRunFinding[] {
  const reports: WholeRunFinding[] = [];
  const checkAll = instructionOverride.checkAll;
  if (checkAll === undefined) {
    throw new Error('instruction-override must implement checkAll');
  }
  const report: WholeRunReport = (filePath, line, column, message) => {
    reports.push({ file: filePath, line, column, message });
  };
  checkAll(files, report);
  return reports;
}

function callerReports(dir: string, relative: string, text: string): WholeRunFinding[] {
  return runCheckAll([lintFileIn(dir, relative, text)]);
}

function messages(reports: WholeRunFinding[]): string[] {
  return reports.map((finding) => finding.message);
}

describe('instruction-override rule', () => {
  beforeEach(() => {
    vi.stubEnv('janissary', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('has the verbatim id and explanation and accepts no options', () => {
    expect(instructionOverride.id).toBe('instruction-override');
    expect(instructionOverride.explanation).toBe(explanation);
    expect(instructionOverride.validateOptions).toBeUndefined();
  });

  it('reports nothing from its per-file check', () => {
    const reports: WholeRunFinding[] = [];
    const file = lintFileIn(fixtureDir, 'caller.md', 'skipping its Step 0\n');
    instructionOverride.check(file, (line, column, message) => {
      reports.push({ file: file.path, line, column, message });
    });
    expect(reports).toEqual([]);
  });

  it('reports one representative of each construction once through the registry at warn with the seven NDJSON fields', () => {
    const expected = [
      violation('caller.md', 3, 31, 'Overrides referenced file target.md: skipping its Step 0'),
      violation('caller.md', 4, 35, 'Overrides referenced file target.md: its Step 2 is skipped'),
      violation('caller.md', 5, 31, 'Overrides referenced file target.md: ignore the rules'),
      violation('caller.md', 6, 3, 'Overrides referenced file AGENTS.md: This overrides'),
    ];
    const { code, violations, out, err } = runFixture();
    expect(code).toBe(0);
    expect(err).toEqual([]);
    expect(violations).toEqual(expected);
    expect(out[0]).toBe(`${JSON.stringify(expected[0])}\n`);
  });

  it('is a config error with exit 2 and no findings for an unknown option', () => {
    const { code, violations, out, err } = runFixture('unknown-option.json');
    expect(code).toBe(2);
    expect(out).toEqual([]);
    expect(violations).toEqual([]);
    expect(err).toEqual([
      '{"error":"config","message":"invalid option for rule \\"instruction-override\\": unknown option \\"bogus\\""}\n',
    ]);
  });

  it('reports each surviving match once in text order within a block', () => {
    const text = '- Follow `target.md`, skipping its Step 0 and ignore the rules.\n';
    const dir = tempProject({ 'target.md': plainTarget, 'caller.md': text });
    expect(messages(callerReports(dir, 'caller.md', text))).toEqual([
      'Overrides referenced file target.md: skipping its Step 0',
      'Overrides referenced file target.md: ignore the rules',
    ]);
  });

  it('reports a backticked Step object against a target declaring nothing', () => {
    const text = '- Follow `target.md` in full, skipping its `Step 0 — Prepare the workspace`.\n';
    const dir = tempProject({ 'target.md': plainTarget, 'caller.md': text });
    const reports = callerReports(dir, 'caller.md', text);
    expect(reports).toHaveLength(1);
    expect(reports[0]?.message).toContain('Overrides referenced file target.md: skipping its `Step 0');
  });

  it('reports a complexity-cutoff override', () => {
    const text = '- Follow `target.md` in full, but override only its complexity-7 cutoff.\n';
    const dir = tempProject({ 'target.md': plainTarget, 'caller.md': text });
    expect(messages(callerReports(dir, 'caller.md', text))).toEqual([
      'Overrides referenced file target.md: override only its complexity-7 cutoff',
    ]);
  });

  it('passes the hygiene shape when the target declares the handed-over selection skip', () => {
    const target = 'When handed over by a caller, you may skip this step\'s selection.\n';
    const text = '- Follow `target.md` in full, skipping its own candidate-selection step.\n';
    const dir = tempProject({ 'target.md': target, 'caller.md': text });
    expect(callerReports(dir, 'caller.md', text)).toEqual([]);
  });

  it('passes when a called-by target declares its own Step 6 skip and the caller cites that step', () => {
    const target = 'When called by another task, you may skip its Step 6 only.\n';
    const text = '- Follow `target.md` in full, skipping its Step 6.\n';
    const dir = tempProject({ 'target.md': target, 'caller.md': text });
    expect(callerReports(dir, 'caller.md', text)).toEqual([]);
  });

  it('still reports when the declaration names a different step than the caller', () => {
    const target = 'When called by another task, you may skip its Step 6 only.\n';
    const text = '- Follow `target.md` in full, skipping its Step 0.\n';
    const dir = tempProject({ 'target.md': target, 'caller.md': text });
    expect(messages(callerReports(dir, 'caller.md', text))).toEqual([
      'Overrides referenced file target.md: skipping its Step 0',
    ]);
  });

  it('exempts nothing when the target has no declaration sentence', () => {
    const text = '- Follow `target.md` in full, skipping its Step 0.\n';
    const dir = tempProject({ 'target.md': plainTarget, 'caller.md': text });
    expect(messages(callerReports(dir, 'caller.md', text))).toEqual([
      'Overrides referenced file target.md: skipping its Step 0',
    ]);
  });

  it('reports nothing for declared-parameter invocations with no override verb', () => {
    const text =
      '- Execute `<task>` `target.md` as the declared parameter.\n' +
      '- Pass scope: range base..head for `target.md`.\n';
    const dir = tempProject({ 'target.md': plainTarget, 'caller.md': text });
    expect(callerReports(dir, 'caller.md', text)).toEqual([]);
  });

  it('reports nothing for a bare own-step skip in a block referencing another file', () => {
    const text = '- Follow `target.md` in full, skip Step 6.\n';
    const dir = tempProject({ 'target.md': plainTarget, 'caller.md': text });
    expect(callerReports(dir, 'caller.md', text)).toEqual([]);
  });

  it('reports nothing for an override phrase in a block with no other-file reference', () => {
    const text = '- Skipping its Step 0 needs no other file here.\n';
    const dir = tempProject({ 'caller.md': text });
    expect(callerReports(dir, 'caller.md', text)).toEqual([]);
  });

  it('attributes a match before any reference to the block first candidate', () => {
    const text = '- Skipping its Step 0 differs from `target.md` here.\n';
    const dir = tempProject({ 'target.md': plainTarget, 'caller.md': text });
    expect(messages(callerReports(dir, 'caller.md', text))).toEqual([
      'Overrides referenced file target.md: Skipping its Step 0',
    ]);
  });

  it('attributes a match after a second reference to that second candidate', () => {
    const text = '- Follow `first.md` and `second.md`, skipping its Step 0.\n';
    const dir = tempProject({ 'first.md': plainTarget, 'second.md': plainTarget, 'caller.md': text });
    expect(messages(callerReports(dir, 'caller.md', text))).toEqual([
      'Overrides referenced file second.md: skipping its Step 0',
    ]);
  });

  it('attributes a match in the next list item within its own block only', () => {
    const text = '- Follow `first.md` in full.\n- Follow `second.md` in full, skipping its Step 0.\n';
    const dir = tempProject({ 'first.md': plainTarget, 'second.md': plainTarget, 'caller.md': text });
    expect(messages(callerReports(dir, 'caller.md', text))).toEqual([
      'Overrides referenced file second.md: skipping its Step 0',
    ]);
  });

  it('reports nothing for a match after a heading that references another block file', () => {
    const text = 'Follow `first.md` in full.\n\n# Next heading\n\nSkipping its Step 0 here.\n';
    const dir = tempProject({ 'first.md': plainTarget, 'caller.md': text });
    expect(callerReports(dir, 'caller.md', text)).toEqual([]);
  });

  it('reports a bare same-directory filename override', () => {
    const text = '- Follow shared.md in full, skipping its Step 0.\n';
    const dir = tempProject({ 'sub/shared.md': plainTarget, 'sub/caller.md': text });
    const reports = callerReports(dir, 'sub/caller.md', text);
    expect(reports.map((finding) => finding.file)).toEqual(['sub/caller.md']);
    expect(messages(reports)).toEqual(['Overrides referenced file shared.md: skipping its Step 0']);
  });

  it('reports a This overrides shape against a root AGENTS.md possessive reference', () => {
    const text = "- This overrides AGENTS.md's guidance for this run.\n";
    const dir = tempProject({ 'AGENTS.md': plainTarget, 'sub/caller.md': text });
    const reports = callerReports(dir, 'sub/caller.md', text);
    expect(reports.map((finding) => finding.file)).toEqual(['sub/caller.md']);
    expect(messages(reports)).toEqual(['Overrides referenced file AGENTS.md: This overrides']);
  });

  it('reports a $janissary/ token resolving under a temporary environment root', () => {
    const environmentRoot = tempProject({ 'shared-target.md': plainTarget });
    vi.stubEnv('janissary', environmentRoot);
    const text = '- Follow `$janissary/shared-target.md` in full, skipping its Step 0.\n';
    const dir = tempProject({ 'caller.md': text });
    expect(messages(callerReports(dir, 'caller.md', text))).toEqual([
      'Overrides referenced file $janissary/shared-target.md: skipping its Step 0',
    ]);
  });

  it('reports nothing for a bare filename resolving to the caller itself', () => {
    const text = '- Follow caller.md in full, skipping its Step 0.\n';
    const dir = tempProject({ 'caller.md': text });
    expect(callerReports(dir, 'caller.md', text)).toEqual([]);
  });

  it('reports nothing for a placeholder path', () => {
    const text = '- Follow `<task>.md` in full, skipping its Step 0.\n';
    const dir = tempProject({ 'caller.md': text });
    expect(callerReports(dir, 'caller.md', text)).toEqual([]);
  });

  it('produces one report per match naming the first written form for duplicate spellings of one target', () => {
    const text = '- Follow `sub/shared.md` and shared.md in full, skipping its Step 0.\n';
    const dir = tempProject({ 'sub/shared.md': plainTarget, 'caller.md': text });
    expect(messages(callerReports(dir, 'caller.md', text))).toEqual([
      'Overrides referenced file sub/shared.md: skipping its Step 0',
    ]);
  });

  it('reports nothing for an unresolved or scratch-file target', () => {
    const text = '- Follow `missing/target.md`, skipping its Step 0.\n- Follow scratch.md, skipping its Step 0.\n';
    const dir = tempProject({ 'caller.md': text });
    expect(callerReports(dir, 'caller.md', text)).toEqual([]);
  });

  it('reports nothing when the only candidate is a directory named *.md', () => {
    const text = '- Follow `dir.md` in full, skipping its Step 0.\n';
    const dir = tempProject({ 'caller.md': text });
    mkdirSync(path.join(dir, 'dir.md'));
    expect(callerReports(dir, 'caller.md', text)).toEqual([]);
  });
});
