import type { Command } from './types.js';
import { appendCommandOutput } from '../command/append.js';
import { runMemoryAction } from '../memory/actions.js';
import type { ParsedMemoryCommand } from '../memory/command.js';
import { parseMemoryCommand } from '../memory/command.js';
import { listMemoryStoreFiles } from '../memory/directory.js';
import { memoryStoreListText } from '../memory/list.js';
import { memoryOpenTarget } from '../memory/open.js';
import { readMemoryStoreCreated } from '../memory/store.js';
import { validateMemoryArgs } from '../memory/validate.js';

type PrintedForm = Exclude<ParsedMemoryCommand, { action: 'open' }>;

function outputFor(parsed: PrintedForm): string {
  if ('error' in parsed) return parsed.error;
  if (parsed.action === 'list') return memoryStoreListText(listMemoryStoreFiles(), readMemoryStoreCreated);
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
    'memory export <memory-id> "build-memory"',
    'memory get <memory-id> 1',
    'memory update <memory-id> 1 --title title',
    'memory remove <memory-id> 1',
    'memory list',
    'memory open <memory-id>',
  ],
  run: (command_, tab, managers, invocation) => {
    const parsed = parseMemoryCommand(command_);
    const print = (output: string) => appendCommandOutput(managers, tab.label, { input: command_, output }, invocation);
    if ('action' in parsed && parsed.action === 'open') {
      const target = memoryOpenTarget(parsed.memory);
      if ('error' in target) return print(target.error);
      return managers.command.executeCommand('sql', `sql file ${target.path}`, tab.label, tab.index);
    }
    return print(outputFor(parsed));
  },
};
