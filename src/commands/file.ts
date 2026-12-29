import type { Command } from './types.js';
import { appendCommandOutput } from '../command/append.js';
import { runFileCommandInTab } from '../file-commands/in-tab.js';

export const command: Command = {
  name: 'file',
  match: (command_) => /^file\b/i.test(command_),
  samples: [
    'file',
    'file read README.md',
    'file read src/a.ts --offset 10 --limit 5',
    'file glob **/*.ts',
    'file glob *.md --path product --limit 20',
    'file grep TODO',
    'file grep --literal --include *.md request timed out',
    String.raw`file write {"path":"notes.txt","content":"hello\n"}`,
    'file edit {"path":"notes.txt","oldString":"hello","newString":"hi"}',
    'file patch {"patchText":"*** Delete File: old.txt"}',
    'file list .',
    'file stat notes.md',
    'file exists notes.md',
    'file head notes.md -n 5',
    'file tail notes.md',
  ],
  run: async (command_, tab, managers, invocation) => {
    const output = await runFileCommandInTab(managers, tab.label, command_);
    appendCommandOutput(managers, tab.label, { input: command_, output }, invocation);
  },
};
