import { expect, it } from 'vitest';
import { NATIVE_ACP_COMMANDS } from '../../plugins/roles/shared.js';
import { directoryFileCommands } from '../../acp/workspace-runner.js';
import { tabFileCommands } from './in-tab.js';
import { isFileCommandLine } from './predicates.js';

const fileForms = [...NATIVE_ACP_COMMANDS.filter((name) => name.startsWith('file ')), 'file ls'];

it.each(fileForms)('recognizes %s at the gate and matches one runner on each host', (line) => {
  expect(isFileCommandLine(line)).toBe(true);
  expect(tabFileCommands.filter(({ matches }) => matches(line))).toHaveLength(1);
  expect(directoryFileCommands.filter(({ matches }) => matches(line))).toHaveLength(1);
});
