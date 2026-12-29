import { LocalFileSystemPort } from '../file-navigator/filesystem-port.js';
import { globWorkspaceCommand } from '../file-glob/glob.js';
import { fileCommandTable } from '../file-commands/predicates.js';
import { grepWorkspaceCommand } from '../file-grep/grep.js';
import { readWorkspaceCommand } from '../file-read/read.js';
import { runFileMutation } from '../file-write/tab-write.js';
import { parseFileList } from '../file-list/command.js';
import { listFiles } from '../file-list/list-core.js';
import { parseFileStat } from '../file-stat/command.js';
import { statFile } from '../file-stat/stat-core.js';
import { parseFileExists } from '../file-exists/command.js';
import { fileExists } from '../file-exists/exists-core.js';
import { parseFileHeadTail } from '../file-head-tail/command.js';
import { headTail } from '../file-head-tail/head-tail-core.js';
import { providerWorkspaceDeps, type ProviderWorkspaceOptions } from '../web/workspace-deps.js';
import { isWebCommandLine, webSubcommand, WEB_USAGE } from '../web/command-line.js';
import { parseWebFetch } from '../web/fetch/command.js';
import { webFetch } from '../web/fetch/fetch.js';
import { parseWebSearch } from '../web/search/command.js';
import { webSearch } from '../web/search/search.js';
import { isTtsCommandLine } from '../tts/command.js';
import { runWorkspaceTtsCommand } from '../tts/workspace-run.js';

type WorkspaceCommandOptions = ProviderWorkspaceOptions & {
  reportTtsDisabled?: (name: string, reason: string) => void;
};

function runWorkspaceWebCommand(
  line: string, signal: AbortSignal | undefined, options: WorkspaceCommandOptions,
): string | Promise<string> {
  const deps = providerWorkspaceDeps(signal, options);
  const subcommand = webSubcommand(line);
  if (subcommand === 'fetch') {
    const parsed = parseWebFetch(line);
    return 'error' in parsed ? parsed.error : webFetch(parsed, deps);
  }
  if (subcommand === 'search') {
    const parsed = parseWebSearch(line);
    return 'error' in parsed ? parsed.error : webSearch(parsed, deps);
  }
  return WEB_USAGE;
}

type DirectoryRunner = (dir: string, line: string, signal?: AbortSignal) => string | Promise<string>;

export const directoryFileCommands = fileCommandTable<DirectoryRunner>({
  read: (dir, line) => readWorkspaceCommand(dir, line),
  glob: globWorkspaceCommand,
  grep: (dir, line) => grepWorkspaceCommand(dir, line),
  mutation: (dir, line) => runFileMutation(new LocalFileSystemPort(), dir, line),
  list: (dir, line) => {
    const parsed = parseFileList(line);
    return 'error' in parsed ? parsed.error : listFiles(dir, parsed.path);
  },
  stat: (dir, line) => {
    const parsed = parseFileStat(line);
    return 'error' in parsed ? parsed.error : statFile(dir, parsed.path);
  },
  exists: (dir, line) => {
    const parsed = parseFileExists(line);
    return 'error' in parsed ? parsed.error : fileExists(dir, parsed.path);
  },
  headTail: (dir, line) => {
    const parsed = parseFileHeadTail(line);
    return 'error' in parsed ? parsed.error : headTail(dir, parsed);
  },
});

export function runWorkspaceCommandIn(
  dir: string, command: string, signal?: AbortSignal, options: WorkspaceCommandOptions = {},
): string | Promise<string> {
  const normalized = command.trim().replace(/^\//, '');
  if (isWebCommandLine(normalized)) return runWorkspaceWebCommand(normalized, signal, options);
  if (isTtsCommandLine(normalized)) {
    return runWorkspaceTtsCommand(dir, normalized, signal, {
      tokens: options.tokens, fetch: options.fetch, reportDisabled: options.reportTtsDisabled,
    });
  }
  const entry = directoryFileCommands.find(({ matches }) => matches(normalized));
  return entry ? entry.run(dir, normalized, signal) : readWorkspaceCommand(dir, normalized);
}
