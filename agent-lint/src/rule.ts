export interface LintFile {
  path: string;
  absolutePath: string;
  text: string;
  configDir: string;
}

export type Report = (line: number, column: number, message: string) => void;

export type WholeRunReport = (filePath: string, line: number, column: number, message: string) => void;

export type Severity = 'error' | 'warn' | 'off';

export type RuleOptions = Record<string, unknown>;

export interface Rule {
  id: string;
  explanation: string;
  check: (file: LintFile, report: Report, options?: RuleOptions) => void;
  checkAll?: (files: LintFile[], report: WholeRunReport, options?: RuleOptions) => void;
  validateOptions?: (options: RuleOptions) => string | undefined;
}
