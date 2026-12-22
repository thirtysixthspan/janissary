import { LocalFileSystemPort } from '../file-navigator/filesystem-port.js';
import { globWorkspaceCommand } from '../file-glob/glob.js';
import { isFileGlobCommandLine } from '../file-glob/command.js';
import { grepWorkspaceCommand } from '../file-grep/grep.js';
import { isFileGrepCommandLine } from '../file-grep/command.js';
import { readWorkspaceCommand } from '../file-read/read.js';
import { isFileMutationCommandLine } from '../file-write/command.js';
import { runFileMutation } from '../file-write/tab-write.js';
import { isFileListCommandLine, parseFileList } from '../file-list/command.js';
import { listFiles } from '../file-list/list-core.js';
import { isFileStatCommandLine, parseFileStat } from '../file-stat/command.js';
import { statFile } from '../file-stat/stat-core.js';
import { isFileExistsCommandLine, parseFileExists } from '../file-exists/command.js';
import { fileExists } from '../file-exists/exists-core.js';
import { isFileHeadTailCommandLine, parseFileHeadTail } from '../file-head-tail/command.js';
import { headTail } from '../file-head-tail/head-tail-core.js';
import { getProjectTokens, type ProjectTokens } from '../project/tokens.js';
import { isWebCommandLine, webSubcommand, WEB_USAGE } from '../web/command-line.js';
import { parseWebFetch } from '../web/fetch/command.js';
import { webFetch } from '../web/fetch/fetch.js';
import { parseWebSearch } from '../web/search/command.js';
import { webSearch } from '../web/search/search.js';
import { isTtsCommandLine } from '../tts/command.js';
import { runWorkspaceTtsCommand } from '../tts/workspace-run.js';

type WorkspaceCommandOptions = {
  tokens?: ProjectTokens;
  fetch?: typeof fetch;
  reportDisabled?: (name: string, reason: string) => void;
  reportTtsDisabled?: (name: string, reason: string) => void;
};

function runWorkspaceWebCommand(
  line: string, signal: AbortSignal | undefined, options: WorkspaceCommandOptions,
): string | Promise<string> {
  const { reportDisabled } = options;
  const deps = {
    tokens: options.tokens ?? getProjectTokens(),
    fetch: options.fetch ?? globalThis.fetch,
    signal,
    ...(reportDisabled !== undefined && { reportDisabled }),
  };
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
  if (isFileMutationCommandLine(normalized)) {
    return runFileMutation(new LocalFileSystemPort(), dir, normalized);
  }
  if (isFileGlobCommandLine(normalized)) return globWorkspaceCommand(dir, normalized, signal);
  if (isFileGrepCommandLine(normalized)) return grepWorkspaceCommand(dir, normalized);
  if (isFileListCommandLine(normalized)) {
    const parsed = parseFileList(normalized);
    return 'error' in parsed ? parsed.error : listFiles(dir, parsed.path);
  }
  if (isFileStatCommandLine(normalized)) {
    const parsed = parseFileStat(normalized);
    return 'error' in parsed ? parsed.error : statFile(dir, parsed.path);
  }
  if (isFileExistsCommandLine(normalized)) {
    const parsed = parseFileExists(normalized);
    return 'error' in parsed ? parsed.error : fileExists(dir, parsed.path);
  }
  if (isFileHeadTailCommandLine(normalized)) {
    const parsed = parseFileHeadTail(normalized);
    return 'error' in parsed ? parsed.error : headTail(dir, parsed);
  }
  return readWorkspaceCommand(dir, normalized);
}
