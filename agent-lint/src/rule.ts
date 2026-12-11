export interface LintFile {
  path: string;
  absolutePath: string;
  text: string;
  configDir: string;
}

export type Report = (line: number, column: number, message: string) => void;

export type Severity = 'error' | 'warn' | 'off';

export interface Rule {
  id: string;
  explanation: string;
  check: (file: LintFile, report: Report) => void;
}
