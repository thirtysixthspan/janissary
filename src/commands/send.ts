import type { Command } from './types.js';
import type { Tab } from '../tab/types.js';
import type { CommandManagers } from './types.js';
import { resolveTarget } from './resolve-target.js';
import { typeIntoHarness } from '../harness/input.js';
import { awaitsTerminal, ownsTerminal } from '../tab/plugin-terminals.js';
import { supportsCommandQueue } from '../command-queue/support.js';
import { appendCommandOutput } from '../command/append.js';
import { readWords } from './parse-tab.js';

/** Parse a `send <label> <text...>` command (the leading `send` is optional). */
export function parseSendCommand(input: string): { label: string; text: string } | { error: string } {
  const body = input.trim().replace(/^send\b\s*/i, '');
  const first = readWords(body).tokens[0];
  if (!first) return { error: 'Usage: send <label> <text>' };
  const text = body.slice(first.end).trim().replaceAll(/\s+/g, ' ');
  if (!text) return { error: 'No text to send.' };
  return { label: first.value, text };
}

function deliverTo(target: Tab, text: string, managers: CommandManagers): string | null {
  if (target.view === 'harness') {
    if (target.harness?.status !== 'running') return `Tab "${target.label}" is not a running harness.`;
    typeIntoHarness(managers.pty, target.harness.ptyId, target.harness.name, text);
    return null;
  }
  if ((ownsTerminal(target, managers.pty) || awaitsTerminal(target, managers.workspace))
    && supportsCommandQueue(target, managers.plugins.declarations)) {
    managers.tab.enqueue(target.label, text);
    return null;
  }
  return `Tab "${target.label}" does not accept input.`;
}

export const command: Command = {
  name: 'send',
  match: (command_) => /^send\b/i.test(command_),
  samples: ['send', 'send hello'],
  run: (command_, tab, managers, invocation) => {
    const append = (text: string) => appendCommandOutput(managers, tab.label, { input: command_, output: text }, invocation);
    const parsed = parseSendCommand(command_);
    if ('error' in parsed) { append(parsed.error); return; }
    const target = resolveTarget(parsed.label, managers, append);
    if (!target) return;
    const error = deliverTo(target, parsed.text, managers);
    if (error) { append(error); return; }
    append(`→ ${parsed.label}: ${parsed.text}`);
  },
};
