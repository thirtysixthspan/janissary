import { describe, expect, it } from 'vitest';
import { listApplicationCommands, resolveApplicationCommand } from './application-commands.js';
import { NATIVE_ACP_COMMANDS } from './plugins/roles/shared.js';

describe('application command inventory', () => {
  const rows = listApplicationCommands();

  it('lists built-ins, bundled plugins, help, and native ACP forms alphabetically', () => {
    expect(rows.some((row) => row.kind === 'native' && row.name === 'tab')).toBe(true);
    expect(rows.some((row) => row.kind === 'builtin' && row.name === 'tab focus')).toBe(true);
    expect(rows.some((row) => row.kind === 'plugin' && row.name === 'conversations')).toBe(true);
    expect(rows.some((row) => row.kind === 'help' && row.name === 'help')).toBe(true);
    expect(rows.some((row) => row.kind === 'native' && row.name === 'db sqlite query')).toBe(true);
    expect(rows.map((row) => row.name)).toEqual(rows.map((row) => row.name).toSorted((a, b) => a.localeCompare(b)));
  });

  it('normalizes aliases, case, and whitespace without including argument text in forms', () => {
    expect(resolveApplicationCommand('  CONVERSATION   title ')?.name).toBe('conversations');
    expect(resolveApplicationCommand(' DB   SQLITE QUERY   inventory select * ')?.name).toBe('db sqlite query');
    expect(rows.find((row) => row.name === 'db sqlite query')?.forms).toEqual(['db sqlite query']);
  });

  it('keeps native tool and parent relationships explicit', () => {
    expect(rows.find((row) => row.name === 'browser goto')).toMatchObject({ parent: 'browser', nativeTool: 'browser' });
    expect(rows.find((row) => row.name === 'db sqlite query')).toMatchObject({ parent: 'db sqlite', nativeTool: 'database' });
    expect(rows.find((row) => row.name === 'question approve')?.nativeTool).toBe('question');
    expect(rows.find((row) => row.name === 'question choose')?.nativeTool).toBe('question');
    expect(rows.find((row) => row.name === 'question pick')?.nativeTool).toBe('question');
    expect(rows.find((row) => row.name === 'question batch')).toEqual({
      name: 'question batch', kind: 'native', aliases: [], forms: ['question batch'], parent: 'question', nativeTool: 'question',
    });
    expect(resolveApplicationCommand('question pick "Which sections?" Intro Body')?.name).toBe('question pick');
    expect(rows.find((row) => row.name === 'tab')).toEqual({
      name: 'tab', kind: 'native', aliases: [], forms: ['tab'], nativeTool: 'tab',
    });
    expect(resolveApplicationCommand('tab focus notes')).toMatchObject({
      name: 'tab focus', kind: 'builtin', forms: ['tab focus'],
    });
    expect(rows.find((row) => row.name === 'file read')).toMatchObject({ kind: 'native', parent: 'file', nativeTool: 'file' });
    expect(rows.find((row) => row.name === 'file glob')).toMatchObject({ kind: 'native', parent: 'file', nativeTool: 'file' });
    expect(rows.find((row) => row.name === 'file grep')).toEqual({
      name: 'file grep', kind: 'native', aliases: [], forms: ['file grep'], parent: 'file', nativeTool: 'file',
    });
    expect(rows.find((row) => row.name === 'file write')).toMatchObject({ kind: 'native', parent: 'file', nativeTool: 'file' });
    expect(rows.find((row) => row.name === 'file edit')).toMatchObject({ kind: 'native', parent: 'file', nativeTool: 'file' });
    expect(rows.find((row) => row.name === 'file patch')).toEqual({
      name: 'file patch', kind: 'native', aliases: [], forms: ['file patch'], parent: 'file', nativeTool: 'file',
    });
    expect(resolveApplicationCommand('file grep')?.name).toBe('file grep');
    expect(resolveApplicationCommand('file grep --literal TODO')?.name).toBe('file grep');
    expect(rows.find((row) => row.name === 'web search')).toMatchObject({ kind: 'native', parent: 'web', nativeTool: 'web' });
    expect(rows.find((row) => row.name === 'web fetch')).toEqual({
      name: 'web fetch', kind: 'native', aliases: [], forms: ['web fetch'], parent: 'web', nativeTool: 'web',
    });
    expect(resolveApplicationCommand('web fetch https://example.com')?.name).toBe('web fetch');
    expect(resolveApplicationCommand('WEB FETCH x')?.name).toBe('web fetch');
    for (const name of ['tts text', 'tts file']) {
      expect(rows.find((row) => row.name === name)).toEqual({
        name, kind: 'native', aliases: [], forms: [name], parent: 'tts', nativeTool: 'tts',
      });
    }
    expect(rows.find((row) => row.name === 'tts')).toMatchObject({ kind: 'builtin' });
    expect(resolveApplicationCommand('TTS TEXT hi')?.name).toBe('tts text');
    expect(resolveApplicationCommand('file glob *.ts')?.name).toBe('file glob');
    expect(resolveApplicationCommand('file write {"path":"a.md"}')?.name).toBe('file write');
    expect(resolveApplicationCommand('file edit {')?.name).toBe('file edit');
    expect(resolveApplicationCommand('file patch {')?.name).toBe('file patch');
  });

  it('gives each new file subcommand its own native row under the file parent', () => {
    const newNames = ['file list', 'file stat', 'file exists', 'file head', 'file tail'];
    for (const name of newNames) {
      expect(rows.find((row) => row.name === name)).toEqual({
        name, kind: 'native', aliases: name === 'file list' ? ['file ls'] : [],
        forms: [name], parent: 'file', nativeTool: 'file',
      });
      expect(resolveApplicationCommand(name)?.name).toBe(name);
      expect(resolveApplicationCommand(`${name} notes.md`)?.name).toBe(name);
    }
    expect(rows.some((row) => row.name === 'file ls')).toBe(false);
    expect(resolveApplicationCommand('file ls')?.name).toBe('file list');
    expect(resolveApplicationCommand('file ls notes.md')?.name).toBe('file list');
  });

  it('gives roles list one native row owned by the roles tool', () => {
    expect(rows.filter((row) => row.name === 'roles list')).toEqual([{
      name: 'roles list', kind: 'native', aliases: [], forms: ['roles list'], parent: 'roles', nativeTool: 'roles',
    }]);
  });

  it('gives each agent memory form its own native row under the memory parent', () => {
    const names = ['memory record', 'memory search', 'memory export', 'memory get', 'memory update', 'memory remove', 'memory list'];
    for (const name of names) {
      expect(rows.find((row) => row.name === name)).toEqual({
        name, kind: 'native', aliases: [], forms: [name], parent: 'memory', nativeTool: 'memory',
      });
    }
    expect(rows.filter((row) => row.nativeTool === 'memory').map((row) => row.name).toSorted((a, b) => a.localeCompare(b)))
      .toEqual(names.toSorted((a, b) => a.localeCompare(b)));
  });

  it('keeps the builtin memory row without a native tool and gives memory open no native row', () => {
    const memory = rows.find((row) => row.kind === 'builtin' && row.name === 'memory');
    expect(memory?.forms).toEqual([
      'memory record', 'memory search', 'memory export', 'memory get', 'memory update', 'memory remove', 'memory list',
      'memory open',
    ]);
    expect(memory?.parent).toBeUndefined();
    expect(memory?.nativeTool).toBeUndefined();
    expect(rows.some((row) => row.name === 'memory open')).toBe(false);
  });

  it('resolves each typed memory form to its native row and memory open to the builtin memory row', () => {
    const names = ['memory record', 'memory search', 'memory export', 'memory get', 'memory update', 'memory remove', 'memory list'];
    for (const name of names) {
      expect(resolveApplicationCommand(name)).toMatchObject({ name, kind: 'native', forms: [name], nativeTool: 'memory' });
      expect(resolveApplicationCommand(`${name.toUpperCase()}  mem-1 "x"`))
        .toMatchObject({ name, kind: 'native', forms: [name] });
    }
    expect(resolveApplicationCommand('memory record mem-1 "x"')?.name).toBe('memory record');
    expect(resolveApplicationCommand('memory open mem-1')).toMatchObject({
      name: 'memory', kind: 'builtin', forms: ['memory open'],
    });
    expect(resolveApplicationCommand('memory open mem-1')?.nativeTool).toBeUndefined();
  });

  it('falls back to the memory command for words that only start with a memory form', () => {
    expect(resolveApplicationCommand('memory recorded x')).toMatchObject({ name: 'memory', kind: 'builtin' });
    expect(resolveApplicationCommand('memory recorded x')?.forms).toEqual([]);
  });

  it('falls back to the file command for words that only start with file grep', () => {
    expect(resolveApplicationCommand('file greps x'))
      .toMatchObject({ name: 'file', kind: 'builtin', forms: ['file'] });
    expect(resolveApplicationCommand('file grep-x x'))
      .toMatchObject({ name: 'file', kind: 'builtin', forms: ['file'] });
  });

  it('falls back to the web command for words that only start with web fetch', () => {
    expect(resolveApplicationCommand('web fetcher x'))
      .toMatchObject({ name: 'web', kind: 'builtin', forms: ['web'] });
  });

  it('falls back to the tts command for words that only start with tts text', () => {
    expect(resolveApplicationCommand('tts texts x')?.name).toBe('tts');
  });

  it('gives each built-in fixed subcommand form its own row linked to its parent', () => {
    expect(rows.find((row) => row.name === 'tab')?.forms).toEqual(['tab']);
    for (const name of ['tab dock', 'tab undock', 'files expand', 'layout window', 'notifications clear', 'schedule cancel', 'open external', 'db sqlite', 'unmonitor --all']) {
      const parent = name.split(' ', 1)[0];
      expect(rows.find((row) => row.name === name)).toMatchObject({ kind: 'builtin', forms: [name], parent });
    }
    expect(rows.find((row) => row.name === 'db sqlite query')?.parent).toBe('db sqlite');
    expect(resolveApplicationCommand('tab dock x')).toMatchObject({ name: 'tab dock', forms: ['tab dock'] });
    expect(resolveApplicationCommand('tab')).toMatchObject({ name: 'tab' });
  });

  it('resolves the search owner before selecting its longest fixed form', () => {
    expect(resolveApplicationCommand('search query')).toMatchObject({ kind: 'plugin', name: 'search' });
    expect(resolveApplicationCommand('search transcript fox')).toMatchObject({ kind: 'builtin', name: 'search' });
  });

  it('lists exactly one plugin row for the commands command', () => {
    const matches = rows.filter((row) => row.kind === 'plugin' && row.name === 'commands');
    expect(matches).toHaveLength(1);
    expect(resolveApplicationCommand('commands enable browser goto'))
      .toMatchObject({ kind: 'plugin', name: 'commands' });
  });

  it('builds builtin rows from core commands once, without the shell alias row', () => {
    expect(rows.filter((row) => row.forms.includes('search transcript'))).toHaveLength(1);
    expect(rows.some((row) => row.forms.includes('!'))).toBe(false);
    expect(rows.some((row) => row.name === '!')).toBe(false);
    expect(rows.find((row) => row.name === 'shell')?.kind).toBe('plugin');
  });

  it('keeps name and form pairs unique while retaining the intentional canonical duplicates', () => {
    const pairs = rows.map((row) => JSON.stringify([row.name, row.forms]));
    expect(new Set(pairs).size).toBe(pairs.length);
    expect(rows.filter((row) => row.name === 'ask').map((row) => row.forms.join('|')).toSorted((left, right) => left.localeCompare(right)))
      .toEqual(['ask', 'ask reset']);
    expect(rows.filter((row) => row.name === 'tell').map((row) => row.forms.join('|')).toSorted((left, right) => left.localeCompare(right)))
      .toEqual(['tell', 'tell reset']);
  });

  it('selects the fixed form that carries the canonical policy key', () => {
    expect(resolveApplicationCommand('ask reset')).toMatchObject({ name: 'ask', forms: ['ask reset'] });
    expect(resolveApplicationCommand('browser goto https://example.com'))
      .toMatchObject({ name: 'browser goto', forms: ['browser goto'] });
    expect(resolveApplicationCommand('db sqlite query inventory select *'))
      .toMatchObject({ name: 'db sqlite query', forms: ['db sqlite query'] });
    expect(resolveApplicationCommand('question ask hello'))
      .toMatchObject({ name: 'question ask', forms: ['question ask'] });
    expect(resolveApplicationCommand('question approve 1'))
      .toMatchObject({ name: 'question approve', forms: ['question approve'] });
    expect(resolveApplicationCommand('question batch --id a ask "Q"'))
      .toMatchObject({ name: 'question batch', forms: ['question batch'] });
  });

  it('owns subagent in one parentless native row that resolves every input form', () => {
    const matches = rows.filter((row) => row.name === 'subagent');
    expect(matches).toEqual([{
      name: 'subagent', kind: 'native', aliases: [], forms: ['subagent'], nativeTool: 'subagent',
    }]);
    expect(rows.filter((row) => row.kind === 'native')).toHaveLength(NATIVE_ACP_COMMANDS.length);
    for (const input of [
      'subagent',
      'subagent --role research --task t.md',
      'subagent {"role":"research","task":"t.md"}',
    ]) {
      expect(resolveApplicationCommand(input)).toMatchObject({
        name: 'subagent', kind: 'native', forms: ['subagent'],
      });
    }
  });

  it('lists the file command as a parentless builtin while the native row owns file read input', () => {
    const file = rows.find((row) => row.kind === 'builtin' && row.name === 'file');
    expect(file?.forms).toEqual(['file']);
    expect(file?.parent).toBeUndefined();
    expect(resolveApplicationCommand('file read a.md'))
      .toMatchObject({ name: 'file read', kind: 'native', forms: ['file read'] });
    expect(resolveApplicationCommand('file')).toMatchObject({ name: 'file', kind: 'builtin', forms: ['file'] });
  });

  it('lists the web command as a parentless builtin', () => {
    const web = rows.find((row) => row.kind === 'builtin' && row.name === 'web');
    expect(web?.forms).toEqual(['web']);
    expect(web?.parent).toBeUndefined();
    expect(resolveApplicationCommand('web')).toMatchObject({ name: 'web', kind: 'builtin', forms: ['web'] });
  });
});
