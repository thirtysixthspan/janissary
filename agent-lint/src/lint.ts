import path from 'node:path';
import type { LintFile, Rule, RuleOptions, Severity, WholeRunReport } from './rule.js';

export interface EnabledRule {
  rule: Rule;
  severity: Exclude<Severity, 'off'>;
  options?: RuleOptions;
}

function errorDetail(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return error instanceof Error ? error.message : String(error);
}

export function lintFiles(
  files: string[],
  configDir: string,
  enabled: EnabledRule[],
  readFile: (absolutePath: string) => string,
  writeOut: (line: string) => void,
): boolean {
  let sawError = false;
  const shouldCollect = enabled.some(({ rule }) => rule.checkAll !== undefined);
  const collected: LintFile[] = [];
  const writeFinding = (
    rule: Rule,
    severity: Exclude<Severity, 'off'>,
    filePath: string,
    line: number,
    column: number,
    message: string,
  ): void => {
    if (severity === 'error') {
      sawError = true;
    }
    writeOut(
      `${JSON.stringify({
        ruleId: rule.id,
        explanation: rule.explanation,
        file: filePath,
        line,
        column,
        severity,
        message,
      })}\n`,
    );
  };
  for (const entry of files) {
    const absolutePath = path.resolve(configDir, entry);
    const relativePath = path.relative(configDir, absolutePath).split(path.sep).join('/');
    let text: string;
    try {
      text = readFile(absolutePath);
    } catch (error) {
      throw new Error(`cannot read ${relativePath}: ${errorDetail(error)}`);
    }
    const file: LintFile = { path: relativePath, absolutePath, text, configDir };
    if (shouldCollect) {
      collected.push(file);
    }
    for (const { rule, severity, options } of enabled) {
      const report = (line: number, column: number, message: string): void => {
        writeFinding(rule, severity, relativePath, line, column, message);
      };
      rule.check(file, report, options);
    }
  }
  for (const { rule, severity, options } of enabled) {
    const checkAll = rule.checkAll;
    if (checkAll !== undefined) {
      const report: WholeRunReport = (filePath, line, column, message): void => {
        writeFinding(rule, severity, filePath, line, column, message);
      };
      checkAll(collected, report, options);
    }
  }
  return sawError;
}
