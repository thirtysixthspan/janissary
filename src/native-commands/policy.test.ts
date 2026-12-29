import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NativeCommandSettingsManager } from './manager.js';
import { disabledApplicationCommand } from './policy.js';
import { effectiveCommandSetting } from './effective-setting.js';
import type { CommandSettingsSnapshot } from './settings-types.js';

const snapshot = {
  commands: [{
    name: 'browser goto', kind: 'native', aliases: [], forms: ['browser goto'],
    enabled: true, agentAccess: false, effectiveEnabled: true, effectiveAgentAccess: false,
  }],
  source: 'default',
  path: '',
} as const satisfies CommandSettingsSnapshot;

const disabledAsk = {
  ...snapshot,
  commands: [{
    name: 'ask', kind: 'builtin', aliases: [], forms: ['ask'],
    enabled: false, agentAccess: true, effectiveEnabled: false, effectiveAgentAccess: true,
  }],
} as const satisfies CommandSettingsSnapshot;

const disabledFileRead = {
  ...snapshot,
  commands: [{
    name: 'file', kind: 'builtin', aliases: [], forms: ['file'],
    enabled: true, agentAccess: true, effectiveEnabled: true, effectiveAgentAccess: true,
  }, {
    name: 'file read', kind: 'native', aliases: [], forms: ['file read'], parent: 'file',
    enabled: false, agentAccess: true, effectiveEnabled: false, effectiveAgentAccess: true,
  }],
} as const satisfies CommandSettingsSnapshot;

const disabledFileGlob = {
  ...snapshot,
  commands: [{
    name: 'file', kind: 'builtin', aliases: [], forms: ['file'],
    enabled: true, agentAccess: true, effectiveEnabled: true, effectiveAgentAccess: true,
  }, {
    name: 'file glob', kind: 'native', aliases: [], forms: ['file glob'], parent: 'file',
    enabled: false, agentAccess: true, effectiveEnabled: false, effectiveAgentAccess: true,
  }],
} as const satisfies CommandSettingsSnapshot;

const disabledFileList = {
  ...snapshot,
  commands: [{
    name: 'file', kind: 'builtin', aliases: [], forms: ['file'],
    enabled: true, agentAccess: true, effectiveEnabled: true, effectiveAgentAccess: true,
  }, {
    name: 'file list', kind: 'native', aliases: ['file ls'], forms: ['file list'], parent: 'file',
    enabled: false, agentAccess: true, effectiveEnabled: false, effectiveAgentAccess: true,
  }],
} as const satisfies CommandSettingsSnapshot;

describe('disabledApplicationCommand', () => {
  it('resolves a space-separated line without a fallback', () => {
    expect(disabledApplicationCommand('ask hello', disabledAsk)?.name).toBe('ask');
  });

  it('refuses a punctuation-joined line through the fallback name', () => {
    expect(disabledApplicationCommand('ask:hello', disabledAsk)).toBeUndefined();
    expect(disabledApplicationCommand('ask:hello', disabledAsk, 'ask')?.name).toBe('ask');
  });

  it('refuses a disabled file read row without disabling bare file', () => {
    expect(disabledApplicationCommand('file read a.md', disabledFileRead)?.name).toBe('file read');
    expect(disabledApplicationCommand('file', disabledFileRead)).toBeUndefined();
  });

  it('refuses a disabled file glob row without disabling bare file', () => {
    expect(disabledApplicationCommand('file glob *.ts', disabledFileGlob)?.name).toBe('file glob');
    expect(disabledApplicationCommand('file', disabledFileGlob)).toBeUndefined();
  });

  it('refuses a disabled file list row through both spellings without disabling bare file', () => {
    expect(disabledApplicationCommand('file list', disabledFileList)?.name).toBe('file list');
    expect(disabledApplicationCommand('file ls', disabledFileList)?.name).toBe('file list');
    expect(disabledApplicationCommand('file ls notes.md', disabledFileList)?.name).toBe('file list');
    expect(disabledApplicationCommand('file', disabledFileList)).toBeUndefined();
  });

  it('refuses both file list spellings when the file parent is disabled', () => {
    const settings = current({ file: { enabled: false } });
    expect(effectiveCommandSetting(settings, 'file list').effectiveEnabled).toBe(false);
    expect(disabledApplicationCommand('file list', settings)?.name).toBe('file list');
    expect(disabledApplicationCommand('file ls', settings)?.name).toBe('file list');
  });

  it('does not refuse when the fallback row is enabled', () => {
    expect(disabledApplicationCommand('ask:hello', snapshot, 'ask')).toBeUndefined();
  });
});

describe('effectiveCommandSetting', () => {
  it('reports both values enabled without a snapshot', () => {
    expect(effectiveCommandSetting(undefined, 'browser goto'))
      .toEqual({ effectiveEnabled: true, effectiveAgentAccess: true });
  });

  it('reports both values enabled for a row the snapshot does not list', () => {
    expect(effectiveCommandSetting(snapshot, 'clear'))
      .toEqual({ effectiveEnabled: true, effectiveAgentAccess: true });
  });

  it('reports the effective values of a listed row', () => {
    expect(effectiveCommandSetting(snapshot, 'browser goto'))
      .toEqual({ effectiveEnabled: true, effectiveAgentAccess: false });
  });
});

const roots: string[] = [];
afterEach(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
  roots.length = 0;
});

function current(values: Record<string, { enabled?: boolean; agentAccess?: boolean }>): CommandSettingsSnapshot {
  const base = mkdtempSync(path.join(os.tmpdir(), 'native-command-policy-'));
  roots.push(base);
  mkdirSync(path.join(base, 'project'));
  mkdirSync(path.join(base, 'home', '.janissary'), { recursive: true });
  writeFileSync(path.join(base, 'home', '.janissary', 'commands.json'), JSON.stringify(values));
  return new NativeCommandSettingsManager(path.join(base, 'project'), path.join(base, 'home')).current();
}

describe('file mutation rows', () => {
  it('allows grep for both uses with its default setting', () => {
    const settings = current({});
    expect(effectiveCommandSetting(settings, 'file grep'))
      .toEqual({ effectiveEnabled: true, effectiveAgentAccess: true });
    expect(disabledApplicationCommand('file grep --literal TODO', settings)).toBeUndefined();
  });

  it('disables only file grep when file grep is disabled', () => {
    const settings = current({ 'file grep': { enabled: false } });
    expect(effectiveCommandSetting(settings, 'file grep').effectiveEnabled).toBe(false);
    expect(effectiveCommandSetting(settings, 'file read').effectiveEnabled).toBe(true);
    expect(effectiveCommandSetting(settings, 'file glob').effectiveEnabled).toBe(true);
    expect(effectiveCommandSetting(settings, 'file write').effectiveEnabled).toBe(true);
    expect(effectiveCommandSetting(settings, 'file edit').effectiveEnabled).toBe(true);
    expect(disabledApplicationCommand('file grep --literal TODO', settings)?.name).toBe('file grep');
    expect(disabledApplicationCommand('file greps x', settings)).toBeUndefined();
    expect(disabledApplicationCommand('file', settings)).toBeUndefined();
  });

  it('keeps grep enabled for people while denying it to agents', () => {
    const settings = current({ 'file grep': { agentAccess: false } });
    expect(effectiveCommandSetting(settings, 'file grep'))
      .toEqual({ effectiveEnabled: true, effectiveAgentAccess: false });
    expect(disabledApplicationCommand('file grep --literal TODO', settings)).toBeUndefined();
  });

  it('disables a saved enabled grep child when the file parent is disabled without changing its saved fields', () => {
    const settings = current({ file: { enabled: false }, 'file grep': { enabled: true, agentAccess: true } });
    const grep = settings.commands.find(({ name }) => name === 'file grep');
    expect(grep).toMatchObject({ enabled: true, agentAccess: true, effectiveEnabled: false });
    expect(effectiveCommandSetting(settings, 'file grep').effectiveEnabled).toBe(false);
  });

  it('leaves native file children enabled when only the parent denies agent access', () => {
    const settings = current({ file: { agentAccess: false } });
    expect(effectiveCommandSetting(settings, 'file grep'))
      .toEqual({ effectiveEnabled: true, effectiveAgentAccess: true });
    expect(effectiveCommandSetting(settings, 'file read'))
      .toEqual({ effectiveEnabled: true, effectiveAgentAccess: true });
  });

  it('disables only file write when file write is disabled', () => {
    const settings = current({ 'file write': { enabled: false } });
    expect(effectiveCommandSetting(settings, 'file write').effectiveEnabled).toBe(false);
    expect(effectiveCommandSetting(settings, 'file edit').effectiveEnabled).toBe(true);
    expect(effectiveCommandSetting(settings, 'file read').effectiveEnabled).toBe(true);
  });

  it('disables both mutation rows when file is disabled', () => {
    const settings = current({ file: { enabled: false } });
    expect(effectiveCommandSetting(settings, 'file write').effectiveEnabled).toBe(false);
    expect(effectiveCommandSetting(settings, 'file edit').effectiveEnabled).toBe(false);
  });

  it('disables only file patch when file patch is disabled', () => {
    const settings = current({ 'file patch': { enabled: false } });
    expect(effectiveCommandSetting(settings, 'file patch').effectiveEnabled).toBe(false);
    expect(effectiveCommandSetting(settings, 'file read').effectiveEnabled).toBe(true);
    expect(effectiveCommandSetting(settings, 'file glob').effectiveEnabled).toBe(true);
    expect(effectiveCommandSetting(settings, 'file grep').effectiveEnabled).toBe(true);
    expect(effectiveCommandSetting(settings, 'file write').effectiveEnabled).toBe(true);
    expect(effectiveCommandSetting(settings, 'file edit').effectiveEnabled).toBe(true);
    expect(disabledApplicationCommand('file patch {"patchText":"x"}', settings)?.name).toBe('file patch');
    expect(disabledApplicationCommand('file patching x', settings)).toBeUndefined();
    expect(disabledApplicationCommand('file', settings)).toBeUndefined();
  });

  it('disables file patch when the file parent is disabled', () => {
    const settings = current({ file: { enabled: false } });
    expect(effectiveCommandSetting(settings, 'file patch').effectiveEnabled).toBe(false);
  });

  it('refuses the typed file write through ordinary dispatch when its row is disabled', () => {
    const settings = current({ 'file write': { enabled: false } });
    expect(disabledApplicationCommand('file write {"path":"a.md","content":"x"}', settings)?.name).toBe('file write');
    expect(disabledApplicationCommand('file edit {"path":"a.md"}', settings)).toBeUndefined();
  });
});

describe('memory rows', () => {
  it('refuses a typed memory record through its disabled native row and no other memory form', () => {
    const settings = current({ 'memory record': { enabled: false } });
    expect(effectiveCommandSetting(settings, 'memory record').effectiveEnabled).toBe(false);
    expect(disabledApplicationCommand('memory record mem-1 "x"', settings)?.name).toBe('memory record');
    expect(disabledApplicationCommand('memory search x', settings)).toBeUndefined();
    expect(disabledApplicationCommand('memory list', settings)).toBeUndefined();
    expect(disabledApplicationCommand('memory open mem-1', settings)).toBeUndefined();
    expect(effectiveCommandSetting(settings, 'memory').effectiveEnabled).toBe(true);
  });

  it('refuses a typed memory export through its disabled native row and no other memory form', () => {
    const settings = current({ 'memory export': { enabled: false } });
    expect(effectiveCommandSetting(settings, 'memory export').effectiveEnabled).toBe(false);
    expect(disabledApplicationCommand('memory export mem-1 "build-memory"', settings)?.name).toBe('memory export');
    expect(disabledApplicationCommand('memory record mem-1 "x"', settings)).toBeUndefined();
    expect(disabledApplicationCommand('memory search x', settings)).toBeUndefined();
    expect(disabledApplicationCommand('memory list', settings)).toBeUndefined();
    expect(effectiveCommandSetting(settings, 'memory').effectiveEnabled).toBe(true);
  });

  it('refuses every typed memory line when the memory parent is disabled', () => {
    const settings = current({ memory: { enabled: false } });
    for (const name of ['memory record', 'memory search', 'memory export', 'memory get', 'memory update', 'memory remove', 'memory list']) {
      expect(effectiveCommandSetting(settings, name).effectiveEnabled).toBe(false);
      expect(disabledApplicationCommand(`${name} mem-1`, settings)?.name).toBe(name);
    }
    expect(disabledApplicationCommand('memory open mem-1', settings)?.name).toBe('memory');
  });

  it('keeps the saved fields of a memory child when the memory parent is disabled', () => {
    const settings = current({ memory: { enabled: false }, 'memory record': { enabled: true, agentAccess: true } });
    expect(settings.commands.find(({ name }) => name === 'memory record'))
      .toMatchObject({ enabled: true, agentAccess: true, effectiveEnabled: false, effectiveAgentAccess: false });
  });

  it('keeps a memory row enabled for people while denying it to agents', () => {
    const settings = current({ 'memory remove': { agentAccess: false } });
    expect(effectiveCommandSetting(settings, 'memory remove'))
      .toEqual({ effectiveEnabled: true, effectiveAgentAccess: false });
    expect(effectiveCommandSetting(settings, 'memory get'))
      .toEqual({ effectiveEnabled: true, effectiveAgentAccess: true });
    expect(disabledApplicationCommand('memory remove mem-1', settings)).toBeUndefined();
  });

  it('keeps memory export agent access independent of the parent', () => {
    const parentOff = current({ memory: { agentAccess: false }, 'memory export': { agentAccess: true } });
    expect(effectiveCommandSetting(parentOff, 'memory export'))
      .toEqual({ effectiveEnabled: true, effectiveAgentAccess: true });
    expect(disabledApplicationCommand('memory export mem-1 "x"', parentOff)).toBeUndefined();
    const childOff = current({ 'memory export': { agentAccess: false } });
    expect(effectiveCommandSetting(childOff, 'memory export'))
      .toEqual({ effectiveEnabled: true, effectiveAgentAccess: false });
    expect(effectiveCommandSetting(childOff, 'memory get'))
      .toEqual({ effectiveEnabled: true, effectiveAgentAccess: true });
  });

  it('gives the builtin memory row no agent-access restriction of its own', () => {
    const settings = current({ memory: { agentAccess: false } });
    expect(effectiveCommandSetting(settings, 'memory')).toEqual({ effectiveEnabled: true, effectiveAgentAccess: true });
    expect(effectiveCommandSetting(settings, 'memory record'))
      .toEqual({ effectiveEnabled: true, effectiveAgentAccess: true });
  });
});

describe('web rows', () => {
  it('refuses a typed web search through its disabled native row', () => {
    const settings = current({ 'web search': { enabled: false } });
    expect(disabledApplicationCommand('web search x', settings)?.name).toBe('web search');
    expect(disabledApplicationCommand('web', settings)).toBeUndefined();
  });

  it('refuses a typed web search when its web parent is disabled', () => {
    const settings = current({ web: { enabled: false } });
    expect(effectiveCommandSetting(settings, 'web search').effectiveEnabled).toBe(false);
    expect(disabledApplicationCommand('web search x', settings)?.name).toBe('web search');
    expect(disabledApplicationCommand('web', settings)?.name).toBe('web');
  });

  it('refuses a typed web fetch through its disabled native row', () => {
    const settings = current({ 'web fetch': { enabled: false } });
    expect(disabledApplicationCommand('web fetch https://x', settings)?.name).toBe('web fetch');
    expect(disabledApplicationCommand('web search x', settings)).toBeUndefined();
    expect(disabledApplicationCommand('web', settings)).toBeUndefined();
  });

  it('refuses a typed web fetch when its web parent is disabled', () => {
    const settings = current({ web: { enabled: false } });
    expect(effectiveCommandSetting(settings, 'web fetch').effectiveEnabled).toBe(false);
    expect(disabledApplicationCommand('web fetch https://x', settings)?.name).toBe('web fetch');
  });
});

describe('tts rows', () => {
  it('refuses a typed tts text through its disabled native row and leaves tts file running', () => {
    const settings = current({ 'tts text': { enabled: false } });
    expect(disabledApplicationCommand('tts text hi', settings)?.name).toBe('tts text');
    expect(disabledApplicationCommand('tts file a.txt', settings)).toBeUndefined();
    expect(disabledApplicationCommand('tts', settings)).toBeUndefined();
  });

  it('refuses a typed tts file through its disabled native row and leaves tts text running', () => {
    const settings = current({ 'tts file': { enabled: false } });
    expect(disabledApplicationCommand('tts file a.txt', settings)?.name).toBe('tts file');
    expect(disabledApplicationCommand('tts text hi', settings)).toBeUndefined();
    expect(disabledApplicationCommand('tts', settings)).toBeUndefined();
  });

  it('refuses every typed tts line when the tts parent is disabled, naming the child for a child form', () => {
    const settings = current({ tts: { enabled: false } });
    expect(effectiveCommandSetting(settings, 'tts text').effectiveEnabled).toBe(false);
    expect(effectiveCommandSetting(settings, 'tts file').effectiveEnabled).toBe(false);
    expect(disabledApplicationCommand('tts text hi', settings)?.name).toBe('tts text');
    expect(disabledApplicationCommand('tts file a.txt', settings)?.name).toBe('tts file');
    expect(disabledApplicationCommand('tts', settings)?.name).toBe('tts');
    expect(disabledApplicationCommand('tts speak x', settings)?.name).toBe('tts');
  });
});

describe('tts row', () => {
  it('refuses every typed tts line when the tts row is disabled', () => {
    const settings = current({ tts: { enabled: false } });
    expect(disabledApplicationCommand('tts', settings)?.name).toBe('tts');
    expect(disabledApplicationCommand('tts text hi', settings)).toBeDefined();
    expect(disabledApplicationCommand('tts file a.txt', settings)).toBeDefined();
    expect(disabledApplicationCommand('TTS TEXT hi', settings)).toBeDefined();
  });

  it('allows a typed tts line with its default setting', () => {
    expect(disabledApplicationCommand('tts text hi', current({}))).toBeUndefined();
  });

  it('keeps the tts and web rows apart', () => {
    expect(disabledApplicationCommand('web search x', current({ tts: { enabled: false } }))).toBeUndefined();
    expect(disabledApplicationCommand('tts text hi', current({ web: { enabled: false } }))).toBeUndefined();
  });
});
