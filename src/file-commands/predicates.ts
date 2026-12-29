import { isFileReadCommandLine } from '../file-read/command.js';
import { isFileMutationCommandLine } from '../file-write/command.js';
import { isFileGlobCommandLine } from '../file-glob/command.js';
import { isFileGrepCommandLine } from '../file-grep/command.js';
import { isFileListCommandLine } from '../file-list/command.js';
import { isFileStatCommandLine } from '../file-stat/command.js';
import { isFileExistsCommandLine } from '../file-exists/command.js';
import { isFileHeadTailCommandLine } from '../file-head-tail/command.js';

const FILE_PREDICATES = [
  { kind: 'read', matches: isFileReadCommandLine },
  { kind: 'glob', matches: isFileGlobCommandLine },
  { kind: 'grep', matches: isFileGrepCommandLine },
  { kind: 'mutation', matches: isFileMutationCommandLine },
  { kind: 'list', matches: isFileListCommandLine },
  { kind: 'stat', matches: isFileStatCommandLine },
  { kind: 'exists', matches: isFileExistsCommandLine },
  { kind: 'headTail', matches: isFileHeadTailCommandLine },
] as const;

type FileCommandKind = (typeof FILE_PREDICATES)[number]['kind'];

export function fileCommandTable<Run>(runners: Record<FileCommandKind, Run>) {
  return FILE_PREDICATES.map(({ kind, matches }) => ({ matches, run: runners[kind] }));
}

export function isFileCommandLine(line: string): boolean {
  return FILE_PREDICATES.some(({ matches }) => matches(line));
}
