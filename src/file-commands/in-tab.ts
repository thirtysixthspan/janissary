import type { Managers } from '../managers.js';
import { readFileInTab } from '../file-read/tab-read.js';
import { globFilesInTab } from '../file-glob/tab-glob.js';
import { grepFilesInTab } from '../file-grep/tab-grep.js';
import { mutateFileInTab } from '../file-write/tab-write.js';
import { listFilesInTab } from '../file-list/tab-list.js';
import { statFileInTab } from '../file-stat/tab-stat.js';
import { fileExistsInTab } from '../file-exists/tab-exists.js';
import { headTailInTab } from '../file-head-tail/tab-head-tail.js';
import { fileCommandTable } from './predicates.js';

type TabRunner = (managers: Managers, label: string, line: string, signal?: AbortSignal) => string | Promise<string>;

export const tabFileCommands = fileCommandTable<TabRunner>({
  read: (managers, label, line) => readFileInTab(managers, label, line),
  glob: (managers, label, line, signal) => signal
    ? globFilesInTab(managers, label, line, signal)
    : globFilesInTab(managers, label, line),
  grep: (managers, label, line) => grepFilesInTab(managers, label, line),
  mutation: (managers, label, line) => mutateFileInTab(managers, label, line),
  list: (managers, label, line) => listFilesInTab(managers, label, line),
  stat: (managers, label, line) => statFileInTab(managers, label, line),
  exists: (managers, label, line) => fileExistsInTab(managers, label, line),
  headTail: (managers, label, line) => headTailInTab(managers, label, line),
});

export function runFileCommandInTab(
  managers: Managers, label: string, line: string, signal?: AbortSignal, matchLine = line,
): string | Promise<string> {
  const entry = tabFileCommands.find(({ matches }) => matches(matchLine));
  return entry ? entry.run(managers, label, line, signal) : readFileInTab(managers, label, line);
}
