import { commandExample } from '../acp/command-example.js';
import { quotedWords } from '../command/quoted-words.js';
import type { MemoryRunArgs } from './command-args.js';
import { readOpenId, readRunArgs } from './command-args.js';

export type ParsedMemoryCommand =
  | MemoryRunArgs
  | { action: 'list' }
  | { action: 'open'; memory: string }
  | { error: string };

export const MEMORY_USAGE = [
  'Usage: memory record <memory-id> [--title <title>] [--ref <ref>]... [--] "<content>"',
  '       memory search <memory-id> [--limit <n>] [--] "<query>"',
  '       memory get <memory-id> <n>',
  '       memory update <memory-id> <n> [--title <title>] [--content <text>] [--ref <ref>]... [--no-refs]',
  '       memory remove <memory-id> <n>',
  '       memory list',
  '       memory open <memory-id>',
].join('\n');

const RUN_ACTIONS = new Set(['record', 'search', 'get', 'update', 'remove']);

function parseMemoryTokens(tokens: string[]): ParsedMemoryCommand | undefined {
  const action = tokens[1]?.toLowerCase();
  const rest = tokens.slice(2);
  if (action === 'list') return rest.length === 0 ? { action: 'list' } : undefined;
  if (action === 'open') {
    const memory = readOpenId(rest);
    return memory === undefined ? undefined : { action: 'open', memory };
  }
  if (action === undefined || !RUN_ACTIONS.has(action)) return undefined;
  return readRunArgs(action as MemoryRunArgs['action'], rest);
}

export function parseMemoryCommand(input: string): ParsedMemoryCommand {
  const tokens = quotedWords(input.trim());
  if (!tokens || tokens[0]?.toLowerCase() !== 'memory') return { error: MEMORY_USAGE };
  return parseMemoryTokens(tokens) ?? { error: MEMORY_USAGE };
}

export function isMemoryCommandLine(line: string): boolean {
  return /^memory\s+(record|search|get|update|remove|list)\b/i.test(line);
}

const ALL_MEMORY_COMMANDS = ['record', 'search', 'get', 'update', 'remove', 'list'].map((form) => `memory ${form}`);

function memoryIdPrimer(allowed: readonly string[]): string {
  if (!allowed.includes('memory list')) {
    return 'The store id is a lowercase UUID that the task or the user gives you; you cannot list the stores, so use only an id you were given.';
  }
  return [
    'The store id is a lowercase UUID. Run `memory list` to see the local stores, one line per store,',
    'newest first, as `<created date and time>  <uuid>`. Use the id the task or the user names, and use',
    'the newest store only when you are told to.',
  ].join(' ');
}

export function memoryPrimer(allowed: readonly string[]): string {
  return [
    'This host keeps a memory store that the agents in this session share. Use `memory` commands with',
    `the forms record, search, get, update, remove, and list. ${memoryIdPrimer(allowed)}`,
    '`memory open` is for the human and is not offered to agents. Syntax:',
    '  memory record <memory-id> [--title <title>] [--ref <ref>]... [--] "<content>"',
    '  memory search <memory-id> [--limit <n>] [--] "<query>"',
    '  memory get <memory-id> <n>',
    '  memory update <memory-id> <n> [--title <title>] [--content <text>] [--ref <ref>]... [--no-refs]',
    '  memory remove <memory-id> <n>',
    '  memory list',
    'Quote the content, the query, and any value containing spaces; wrap text with an apostrophe in',
    'double quotes. When a content or query starts with two hyphens, write a bare `--` before it so it',
    'is read as text and not as an option. Put exactly one `memory` command inside a final fenced block',
    'whose info string is exactly `janissary`, without a `janissary` prefix; prose may follow the block. The host runs it and',
    'returns the result to you. When the task is done, reply with the final answer and NO trailing command.',
    'Examples:',
    commandExample('memory record <memory-id> --title "Build tool" --ref src/build.ts "The build uses esbuild."'),
    commandExample('memory search <memory-id> --limit 5 "build tool"'),
    commandExample('memory get <memory-id> 3'),
    commandExample('memory update <memory-id> 3 --content "The build uses Vite." --no-refs'),
    commandExample('memory remove <memory-id> 3'),
    commandExample('memory list'),
  ].join('\n');
}

export const MEMORY_PRIMER = memoryPrimer(ALL_MEMORY_COMMANDS);
