import path from 'node:path';
import type { LintFile, Rule, Severity } from './rule.js';

export interface EnabledRule {
  rule: Rule;
  severity: Exclude<Severity, 'off'>;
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
    for (const { rule, severity } of enabled) {
      const report = (line: number, column: number, message: string): void => {
        if (severity === 'error') {
          sawError = true;
        }
        writeOut(
          `${JSON.stringify({
            ruleId: rule.id,
            explanation: rule.explanation,
            file: relativePath,
            line,
            column,
            severity,
            message,
          })}\n`,
        );
      };
      rule.check(file, report);
    }
  }
  return sawError;
}
