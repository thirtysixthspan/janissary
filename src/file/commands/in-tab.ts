import type { Managers } from '../../managers.js';
import { readFileInTab } from '../read/tab-read.js';
import { globFilesInTab } from '../glob/tab-glob.js';
import { grepFilesInTab } from '../grep/tab-grep.js';
import { mutateFileInTab } from '../write/tab-write.js';
import { listFilesInTab } from '../list/tab-list.js';
import { statFileInTab } from '../stat/tab-stat.js';
import { fileExistsInTab } from '../exists/tab-exists.js';
import { headTailInTab } from '../head-tail/tab-head-tail.js';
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
