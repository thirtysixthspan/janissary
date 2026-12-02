import type { Command } from './types.js';
import { appendCommandOutput } from '../command/append.js';
import { runMemoryAction } from '../memory/actions.js';
import { MEMORY_USAGE, parseMemoryCommand } from '../memory/command.js';
import { validateMemoryArgs } from '../memory/validate.js';

function outputFor(input: string): string {
  const parsed = parseMemoryCommand(input);
  if ('error' in parsed) return parsed.error;
  if (parsed.action === 'list' || parsed.action === 'open') return MEMORY_USAGE;
  const request = validateMemoryArgs(parsed);
  if ('error' in request) return request.error;
  return runMemoryAction(request).text;
}

export const command: Command = {
  name: 'memory',
  match: (command_) => /^memory(\s|$)/i.test(command_),
  samples: [
    'memory record <memory-id> "content"',
    'memory search <memory-id> "query"',
    'memory get <memory-id> 1',
    'memory update <memory-id> 1 --title title',
    'memory remove <memory-id> 1',
    'memory list',
    'memory open <memory-id>',
  ],
  run: (command_, tab, managers, invocation) => {
    appendCommandOutput(managers, tab.label, { input: command_, output: outputFor(command_) }, invocation);
  },
};
