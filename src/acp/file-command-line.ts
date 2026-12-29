import { isFileReadCommandLine } from '../file-read/command.js';
import { isFileMutationCommandLine } from '../file-write/command.js';
import { isFileGlobCommandLine } from '../file-glob/command.js';
import { isFileGrepCommandLine } from '../file-grep/command.js';
import { isFileListCommandLine } from '../file-list/command.js';
import { isFileStatCommandLine } from '../file-stat/command.js';
import { isFileExistsCommandLine } from '../file-exists/command.js';
import { isFileHeadTailCommandLine } from '../file-head-tail/command.js';

const FILE_PREDICATES: ReadonlyArray<(line: string) => boolean> = [
  isFileReadCommandLine,
  isFileGlobCommandLine,
  isFileGrepCommandLine,
  isFileMutationCommandLine,
  isFileListCommandLine,
  isFileStatCommandLine,
  isFileExistsCommandLine,
  isFileHeadTailCommandLine,
];

export function isFileCommandLine(line: string): boolean {
  return FILE_PREDICATES.some((matches) => matches(line));
}
