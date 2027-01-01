import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { command, parseSendCommand } from './send.js';

describe('send command', () => {
  it('has the correct name', () => {
    expect(command.name).toBe('send');
  });

  it('matches send commands', () => {
    expect(command.match('send claude /standup')).toBe(true);
    expect(command.match('SEND claude /standup')).toBe(true);
    expect(command.match('send')).toBe(true);
  });

  it('does not match non-send input', () => {
    expect(command.match('sender')).toBe(false);
    expect(command.match('sen d')).toBe(false);
    expect(command.match('clear')).toBe(false);
  });
});

describe('parseSendCommand', () => {
  it('accepts arguments without the command prefix', () => {
    expect(parseSendCommand('worker echo hi')).toEqual({ label: 'worker', text: 'echo hi' });
  });

  it('accepts a mixed-case prefix and an escaped quote in the target', () => {
    expect(parseSendCommand(String.raw` SEND "team \"A\"" hello`)).toEqual({ label: 'team "A"', text: 'hello' });
  });

  it('keeps an unmatched quote in the text', () => {
    expect(parseSendCommand('send worker echo "hi')).toEqual({ label: 'worker', text: 'echo "hi' });
  });

  it('collapses whitespace only after the target', () => {
    expect(parseSendCommand('send "team  A"  echo\t"one  two"\nnow ')).toEqual({
      label: 'team  A', text: 'echo "one two" now',
    });
  });

  it('returns usage for an unterminated target', () => {
    expect(parseSendCommand('send "worker echo hi')).toEqual({ error: 'Usage: send <label> <text>' });
  });

  it('errors with no args', () => {
    expect(parseSendCommand('send')).toEqual({ error: 'Usage: send <label> <text>' });
  });

  it('errors with no text', () => {
    expect(parseSendCommand('send claude')).toEqual({ error: 'No text to send.' });
  });

  it('parses a label and text', () => {
    expect(parseSendCommand('send claude /standup')).toEqual({ label: 'claude', text: '/standup' });
  });

  it('joins multi-word text', () => {
    expect(parseSendCommand('send worker db vacuum')).toEqual({ label: 'worker', text: 'db vacuum' });
  });

  it('parses a quoted multi-word label', () => {
    expect(parseSendCommand('send "review notes" hello world')).toEqual({ label: 'review notes', text: 'hello world' });
  });
});

describe('send delivery', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function run(command_: string, harness: { name: string; status: string } | undefined): ReturnType<typeof vi.fn> {
    const tab = {
      label: 'target', index: 0, title: 'target', log: [], cmdHistory: [],
      view: 'harness', harness: harness && { ptyId: 'p1', ...harness },
    };
    const input = vi.fn();
    const managers = {
      tab: { tabs: [tab], append: vi.fn() },
      pty: { input },
      command: { dispatchTo: vi.fn() },
    };
    command.run(`send target fix the tests`, tab, managers as never);
    return input;
  }

  it.each(['claude', 'codex'])('frames the text as a bracketed paste for %s', (name) => {
    const input = run('send target fix the tests', { name, status: 'running' });
    expect(input).toHaveBeenCalledWith('p1', '\u{1B}[200~fix the tests\u{1B}[201~');
    vi.advanceTimersByTime(50);
    expect(input).toHaveBeenCalledWith('p1', '\r');
  });

  it('writes the text plain for OpenCode', () => {
    const input = run('send target fix the tests', { name: 'opencode', status: 'running' });
    expect(input).toHaveBeenCalledWith('p1', 'fix the tests');
    vi.advanceTimersByTime(50);
    expect(input).toHaveBeenCalledWith('p1', '\r');
  });

  const plugins = {
    declarations: [
      { id: 'shell', capabilities: ['queueLine', 'nextQueuedLine'] },
      { id: 'serve', capabilities: ['terminalRunning'] },
    ],
  };

  it('queues a line for the command bar of a plugin tab that owns a terminal', () => {
    const target = { label: 'shell', view: 'plugin', plugin: { id: 'shell' }, log: [], cmdHistory: [] };
    const input = vi.fn();
    const append = vi.fn();
    const managers = {
      tab: { tabs: [target], append, enqueue: vi.fn() },
      pty: { terminalIdFor: vi.fn(() => 'shell-pty'), input },
      plugins,
    };

    command.run('send shell ls -al', { label: 'janus', index: 0 }, managers as never);

    expect(managers.pty.terminalIdFor).toHaveBeenCalledWith('shell');
    expect(managers.tab.enqueue).toHaveBeenCalledWith('shell', 'ls -al');
    expect(input).not.toHaveBeenCalled();
    expect(append).toHaveBeenCalledWith('janus', { input: 'send shell ls -al', output: '→ shell: ls -al' });
  });

  it('queues a line for a plugin tab whose workspace clone is still provisioning', () => {
    const target = {
      label: 'docs', view: 'plugin', plugin: { id: 'shell' }, workspaceDir: '/repo/.janissary/workspace/docs', log: [], cmdHistory: [],
    };
    const append = vi.fn();
    const managers = {
      tab: { tabs: [target], append, enqueue: vi.fn() },
      pty: { terminalIdFor: vi.fn(), input: vi.fn() },
      workspace: { provisioning: vi.fn(() => true) },
      plugins,
    };

    command.run('send docs pwd', { label: 'janus', index: 0 }, managers as never);

    expect(managers.workspace.provisioning).toHaveBeenCalledWith('/repo/.janissary/workspace/docs');
    expect(managers.tab.enqueue).toHaveBeenCalledWith('docs', 'pwd');
    expect(append).toHaveBeenCalledWith('janus', { input: 'send docs pwd', output: '→ docs: pwd' });
  });

  it('keeps rejecting plugin tabs without an owned terminal', () => {
    const target = { label: 'viewer', view: 'plugin', log: [], cmdHistory: [] };
    const append = vi.fn();
    const input = vi.fn();
    const managers = {
      tab: { tabs: [target], append },
      pty: { terminalIdFor: vi.fn(), input },
    };

    command.run('send viewer ls', { label: 'janus', index: 0 }, managers as never);

    expect(input).not.toHaveBeenCalled();
    expect(append).toHaveBeenCalledWith('janus', {
      input: 'send viewer ls', output: 'Tab "viewer" does not accept input.',
    });
  });

  it('refuses a plugin tab that owns a terminal but declares no command queue, such as a web server tab', () => {
    const target = { label: 'serve', view: 'plugin', plugin: { id: 'serve' }, log: [], cmdHistory: [] };
    const append = vi.fn();
    const input = vi.fn();
    const managers = {
      tab: { tabs: [target], append, enqueue: vi.fn() },
      pty: { terminalIdFor: vi.fn(() => 'serve-pty'), input },
      plugins,
    };

    command.run('send serve hello', { label: 'janus', index: 0 }, managers as never);

    expect(managers.tab.enqueue).not.toHaveBeenCalled();
    expect(input).not.toHaveBeenCalled();
    expect(append).toHaveBeenCalledWith('janus', {
      input: 'send serve hello', output: 'Tab "serve" does not accept input.',
    });
  });
});
