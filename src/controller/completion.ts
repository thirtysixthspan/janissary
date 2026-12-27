import { homedir } from 'node:os';
import { completeCommandLine } from '../completion/index.js';
import { completionPolicy } from '../completion/command-policy.js';
import type { Managers } from '../managers.js';
import type { CompletionResult } from '../completion/types.js';
import { listPersonas } from '../personas.js';
import { catalogRunscripts } from '../schedule/system/runscript/files.js';
import { byLabelOrAlias } from '../tab/lookup.js';
import type { FilesCompletions } from '../completion/files.js';
import { localReadRoot } from '../file-read/tab-read.js';
import { readHostsFile } from '../plugins/hosts/hosts-file.js';
import type { DirectoryReader } from '../completion/fs.js';
import { readCompletionCursor } from '../completion/cursor.js';
import { splitToken } from '../completion/helpers.js';
import { readRemoteDirectory } from '../completion/remote-directory.js';

export async function completeInTab(
  managers: Managers, text: string, cursor: number, label: string,
): Promise<CompletionResult> {
  const tab = managers.tab.byLabel(label);
  if (!tab?.remote) return complete(managers, text, cursor, label);
  const { dir } = splitToken(readCompletionCursor(text, cursor).token, managers.tab.workingDirOf(tab.label));
  const listing = await readRemoteDirectory(managers, tab.label, dir);
  return complete(managers, text, cursor, tab.label, (asked) => (asked === dir ? listing : undefined));
}

export function complete(
  managers: Managers, text: string, cursor: number, label?: string, readDirectory?: DirectoryReader,
): CompletionResult {
  const tab = (label ? managers.tab.byLabel(label) : undefined) ?? managers.tab.cur();
  const cwd = managers.tab.workingDirOf(tab.label);
  const labels = managers.tab.allLabelOrAliasNames();
  const navigatorLabels = managers.tab.tabs.filter((candidate) => candidate.files).map((candidate) => candidate.label);
  const files: FilesCompletions = {
    labels,
    navigators: navigatorLabels,
    workingDirOf: (name) => {
      const target = byLabelOrAlias(managers.tab.tabs, name);
      return target && !target.remote ? managers.tab.workingDirOf(target.label) : undefined;
    },
  };
  const actionTabs = managers.tab.tabs.filter((t) => t.view !== 'monitor');
  const groups = [...new Set(actionTabs.map((t) => t.group))].toSorted((a, b) => a - b).map((g) => `group:${g}`);
  const targets = [...actionTabs.map((t) => t.label).filter((l) => l !== tab.label), ...groups];
  let scripts: string[] = [];
  try { scripts = catalogRunscripts(managers.tab.launchDir); } catch { /* An unsafe catalog has no suggestions. */ }
  const currentEntries = 'systemSchedule' in managers ? managers.systemSchedule.list() : [];
  const sortedNames = (entries: typeof currentEntries) =>
    [...new Set(entries.map((entry) => entry.id))].toSorted((left, right) => left.localeCompare(right));
  const names = sortedNames(currentEntries);
  const activeRecurringNames = sortedNames(currentEntries.filter((entry) => entry.recurring && !entry.paused));
  const pausedNames = sortedNames(currentEntries.filter((entry) => entry.paused === true));
  return completeCommandLine(text, cursor, cwd, {
    labels,
    connections: managers.connection.completionConnections(tab.label),
    monitor: { personas: listPersonas('monitor'), names: managers.monitor.namesFor(tab.label), targets },
    systemSchedule: { names, scripts, activeRecurringNames, pausedNames },
    files,
    modelsFor: (harness) => managers.models.modelsFor(harness),
    policy: completionPolicy(managers.nativeCommandSettings?.current()),
    fileReadRoot: localReadRoot(managers, tab.label),
    hostNames: () => readHostsFile(managers.tab.launchDir, homedir()).hosts.map((host) => host.name),
    readDirectory,
  });
}
