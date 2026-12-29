import { NATIVE_ACP_COMMANDS } from '../plugins/roles/shared.js';
import type { ApplicationCommandNativeTool } from '../shared/application-commands.js';
import { normalizeCommandName } from '../shared/command-matching.js';

export type NativeCommandTool = ApplicationCommandNativeTool;
type NativeCommandName = (typeof NATIVE_ACP_COMMANDS)[number];

const NATIVE_COMMAND_TOOLS = {
  'db sqlite create': 'database',
  'db sqlite delete': 'database',
  'db sqlite query': 'database',
  'db sqlite list': 'database',
  'browser goto': 'browser',
  'browser content': 'browser',
  'browser eval': 'browser',
  'question ask': 'question',
  'question approve': 'question',
  'question choose': 'question',
  'question pick': 'question',
  'question batch': 'question',
  'file read': 'file',
  'file glob': 'file',
  'file grep': 'file',
  'file write': 'file',
  'file edit': 'file',
  'file patch': 'file',
  'file list': 'file',
  'file stat': 'file',
  'file exists': 'file',
  'file head': 'file',
  'file tail': 'file',
  'web search': 'web',
  'web fetch': 'web',
  'tts text': 'tts',
  'tts file': 'tts',
  'roles list': 'roles',
  subagent: 'subagent',
  tab: 'tab',
  'memory record': 'memory',
  'memory search': 'memory',
  'memory export': 'memory',
  'memory get': 'memory',
  'memory update': 'memory',
  'memory remove': 'memory',
  'memory list': 'memory',
  notify: 'notify',
} satisfies Record<NativeCommandName, NativeCommandTool>;

export function matchesNativeCommand(command: string, name: string): boolean {
  const words = normalizeCommandName(command).split(' ');
  return name.split(' ').every((part, index) => words[index] === part);
}

const FILE_LS_ALIAS = /^\s*file\s+ls(?=\s|$)/i;

export function nativeCommandName(command: string): NativeCommandName | undefined {
  const canonical = command.replace(FILE_LS_ALIAS, 'file list');
  return NATIVE_ACP_COMMANDS.find((candidate) => matchesNativeCommand(canonical, candidate));
}

export function nativeCommandTool(command: string): NativeCommandTool | undefined {
  const native = nativeCommandName(command);
  return native === undefined ? undefined : NATIVE_COMMAND_TOOLS[native];
}

export function isNativeCommand(command: string): boolean {
  return nativeCommandTool(command) !== undefined;
}
