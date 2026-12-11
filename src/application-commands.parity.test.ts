import { describe, expect, it } from 'vitest';
import { listApplicationCommands, resolveApplicationCommand } from './application-commands.js';
import { COMMAND_FORMS } from './commands/forms.js';
import { coreCommands } from './commands/index.js';

const rows = listApplicationCommands();
const registryNames = new Set(coreCommands.map((command) => command.name));

describe('application command forms parity', () => {
  it('declares forms for every core command except the shell plugin', () => {
    const missing = coreCommands
      .filter((command) => command.name !== 'shell')
      .filter((command) => !Object.hasOwn(COMMAND_FORMS, command.name))
      .map((command) => command.name);
    expect(missing).toEqual([]);
  });

  it('keeps no declaration for a command outside the registry', () => {
    const stale = Object.keys(COMMAND_FORMS).filter((name) => !registryNames.has(name));
    expect(stale).toEqual([]);
  });

  it('resolves every declared form to a row that carries it', () => {
    for (const [name, declaration] of Object.entries(COMMAND_FORMS)) {
      for (const form of declaration.forms) {
        const row = resolveApplicationCommand(form);
        expect(row, `${name} / ${form}`).toBeDefined();
        expect(row?.forms, `${name} / ${form}`).toContain(form);
      }
    }
  });

  it('accepts every declared form at its owning command, with no earlier command claiming it', () => {
    for (const [key, declaration] of Object.entries(COMMAND_FORMS)) {
      const ownerName = coreCommands.some((command) => command.name === key)
        ? key
        : declaration.parent ?? declaration.name;
      const owner = coreCommands.find((command) => command.name === ownerName);
      if (!owner) throw new Error(`no core command ${ownerName} owns ${key}`);
      const ownerIndex = coreCommands.indexOf(owner);
      for (const form of declaration.forms) {
        expect(owner.match(form), `${key} / ${form} owner ${ownerName}`).toBe(true);
        const earlier = coreCommands.slice(0, ownerIndex)
          .filter((command) => command.match(form))
          .map((command) => command.name);
        expect(earlier, `${key} / ${form}`).toEqual([]);
      }
    }
  });

  it('resolves search transcript to the builtin search row ahead of the plugin search claim', () => {
    expect(resolveApplicationCommand('search transcript fox')).toMatchObject({
      kind: 'builtin', name: 'search', forms: ['search transcript'],
    });
    expect(resolveApplicationCommand('search query')).toMatchObject({ kind: 'plugin', name: 'search' });
  });

  it('resolves file ls to the file list native row', () => {
    expect(rows.find((row) => row.name === 'file list')).toMatchObject({
      kind: 'native', parent: 'file', aliases: ['file ls'],
    });
    expect(rows.some((row) => row.name === 'file ls')).toBe(false);
    expect(resolveApplicationCommand('file ls')).toMatchObject({ kind: 'native', name: 'file list' });
    expect(resolveApplicationCommand('file ls notes.md')).toMatchObject({ kind: 'native', name: 'file list' });
  });

  it('names a real command row as every declared parent', () => {
    for (const [name, declaration] of Object.entries(COMMAND_FORMS)) {
      if (declaration.parent === undefined) continue;
      expect(rows.some((row) => row.name === declaration.parent), `${name} / ${declaration.parent}`).toBe(true);
    }
  });
});
