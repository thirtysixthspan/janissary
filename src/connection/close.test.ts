import { afterAll, describe, it, expect, vi } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeConnection } from './close.js';
import { makeTab } from '../tab/index.js';
import type { Managers } from '../managers.js';

const ROOT = mkdtempSync(path.join(tmpdir(), 'janus-close-'));
mkdirSync(path.join(ROOT, '.janissary'), { recursive: true });
writeFileSync(path.join(ROOT, '.janissary', 'roles.json'), JSON.stringify({
  ask: { description: 'Questions.', entries: [] },
  tell: { description: 'Tasks.', entries: [] },
  'review-bot': { description: 'Reviews.', entries: [{ harness: 'opencode', model: 'opencode/review' }] },
}));
afterAll(() => { rmSync(ROOT, { recursive: true, force: true }); });

function makeManagers(overrides: Partial<Managers> = {}): Managers {
  return {
    database: { close: vi.fn(() => false) },
    shell: { close: vi.fn(() => false) },
    acp: { close: vi.fn(() => false), label: vi.fn(() => { /* no named session */ }) },
    monitor: { stop: vi.fn(() => false) },
    pty: { kill: vi.fn(), killTerminal: vi.fn(() => false) },
    tab: { tabs: [], launchDir: ROOT },
    ...overrides,
  } as unknown as Managers;
}

describe('closeConnection', () => {
  it('closes an open sqlite connection', () => {
    const managers = makeManagers({ database: { close: vi.fn(() => true) } } as unknown as Partial<Managers>);

    const outcome = closeConnection('sqlite', 'mydb', managers, 'main');

    expect(managers.database.close).toHaveBeenCalledWith('mydb');
    expect(outcome).toEqual({ closed: true, text: 'Closed connection sqlite:mydb.' });
  });

  it('reports when there is no open sqlite connection', () => {
    const managers = makeManagers();

    const outcome = closeConnection('sqlite', 'mydb', managers, 'main');

    expect(outcome).toEqual({ closed: false, text: 'No open connection sqlite:mydb.' });
  });

  it('closes an open shell connection', () => {
    const managers = makeManagers({ shell: { close: vi.fn(() => true) } } as unknown as Partial<Managers>);

    const outcome = closeConnection('shell', 'anything', managers, 'main');

    expect(managers.shell.close).toHaveBeenCalledWith('main');
    expect(outcome.closed).toBe(true);
    expect(outcome.text).toContain('Closed connection shell:');
  });

  it('reports when there is no open shell connection', () => {
    const managers = makeManagers();

    const outcome = closeConnection('shell', 'anything', managers, 'main');

    expect(outcome).toEqual({ closed: false, text: 'No open connection shell:anything.' });
  });

  it('closes the tab\'s own acp session and names the session that closed', () => {
    const managers = makeManagers({ acp: { close: vi.fn(() => true), label: vi.fn(() => 'anthropic/claude-sonnet') } } as unknown as Partial<Managers>);

    const outcome = closeConnection('acp', 'anthropic/claude-sonnet', managers, 'main');

    expect(managers.acp.close).toHaveBeenCalledWith('main', undefined, 'ask');
    expect(outcome).toEqual({ closed: true, text: 'Closed connection acp:ask:anthropic/claude-sonnet.' });
  });

  it('closes a session still connecting, which has no name yet, under the id typed', () => {
    const managers = makeManagers({ acp: { close: vi.fn(() => true), label: vi.fn(() => { /* not yet named */ }) } } as unknown as Partial<Managers>);

    const outcome = closeConnection('acp', 'agent', managers, 'main');

    expect(managers.acp.close).toHaveBeenCalledWith('main', undefined, 'ask');
    expect(outcome).toEqual({ closed: true, text: 'Closed connection acp:ask:agent.' });
  });

  it('reports when there is no open acp connection, naming the id typed', () => {
    const managers = makeManagers();

    const outcome = closeConnection('acp', 'anything', managers, 'main');

    expect(outcome).toEqual({ closed: false, text: 'No open connection acp:anything.' });
  });

  it('stops the tab\'s monitor named by the id and leaves the tab\'s own session alone', () => {
    const stop = vi.fn(() => true);
    const acpClose = vi.fn(() => true);
    const managers = makeManagers({ monitor: { stop }, acp: { close: acpClose, label: vi.fn(() => 'opencode/x') } } as unknown as Partial<Managers>);

    const outcome = closeConnection('acp', 'security', managers, 'main');

    expect(stop).toHaveBeenCalledWith('main', 'security');
    expect(acpClose).not.toHaveBeenCalled();
    expect(outcome).toEqual({ closed: true, text: 'Closed connection acp:security.' });
  });

  it('falls back to the interactive session close when no monitor matches', () => {
    const managers = makeManagers({ acp: { close: vi.fn(() => true), label: vi.fn(() => 'opencode/big-pickle') } } as unknown as Partial<Managers>);

    const outcome = closeConnection('acp', 'opencode/big-pickle', managers, 'main');

    expect(managers.monitor.stop).toHaveBeenCalledWith('main', 'opencode/big-pickle');
    expect(managers.acp.close).toHaveBeenCalledWith('main', undefined, 'ask');
    expect(outcome).toEqual({ closed: true, text: 'Closed connection acp:ask:opencode/big-pickle.' });
  });

  it('routes the tell alias and tell model prefix to tell and reports the named model', () => {
    const close = vi.fn((_label: string, _output?: unknown, role?: string) => role === 'tell');
    const label = vi.fn((_owner: string, role = 'ask') => role === 'tell' ? 'opencode/tell-model' : 'ask/model');
    const managers = makeManagers({ acp: { close, label } } as unknown as Partial<Managers>);

    const outcome = closeConnection('acp', 'tell:old-model', managers, 'main');

    expect(label).toHaveBeenCalledWith('main', 'tell');
    expect(close.mock.calls[0]?.[0]).toBe('main');
    expect(close.mock.calls[0]?.[2]).toBe('tell');
    expect(outcome).toEqual({ closed: true, text: 'Closed connection acp:tell:opencode/tell-model.' });
  });

  it('uses the selected role and supplied suffix when the session is still connecting', () => {
    const close = vi.fn(() => true);
    const managers = makeManagers({ acp: { close, label: vi.fn() } } as unknown as Partial<Managers>);

    const tellOutcome = closeConnection('acp', 'tell', managers, 'main');
    const askOutcome = closeConnection('acp', 'ask:provider/model', managers, 'main');

    expect(close.mock.calls[0]?.[0]).toBe('main');
    expect(close.mock.calls[0]?.[2]).toBe('tell');
    expect(tellOutcome).toEqual({ closed: true, text: 'Closed connection acp:tell.' });
    expect(close.mock.calls[1]?.[0]).toBe('main');
    expect(close.mock.calls[1]?.[2]).toBe('ask');
    expect(askOutcome).toEqual({ closed: true, text: 'Closed connection acp:ask:provider/model.' });
  });

  it('closes a custom role session addressed by acp:<role>:<model>', () => {
    const close = vi.fn((_label: string, _output?: unknown, role?: string) => role === 'review-bot');
    const label = vi.fn((_owner: string, role = 'ask') => role === 'review-bot' ? 'opencode/review' : undefined);
    const managers = makeManagers({ acp: { close, label } } as unknown as Partial<Managers>);

    const outcome = closeConnection('acp', 'review-bot:opencode/review', managers, 'main');

    expect(label).toHaveBeenCalledWith('main', 'review-bot');
    expect(close.mock.calls[0]?.[2]).toBe('review-bot');
    expect(outcome).toEqual({ closed: true, text: 'Closed connection acp:review-bot:opencode/review.' });
  });

  it('keeps every unrecognized id on the ask fallback and preserves the entered id on failure', () => {
    const close = vi.fn(() => false);
    const managers = makeManagers({ acp: { close, label: vi.fn() } } as unknown as Partial<Managers>);

    const outcome = closeConnection('acp', 'tellish:model', managers, 'main');

    expect(close.mock.calls[0]?.[0]).toBe('main');
    expect(close.mock.calls[0]?.[2]).toBe('ask');
    expect(outcome).toEqual({ closed: false, text: 'No open connection acp:tellish:model.' });
  });

  it('closes an ssh connection found by tab label', () => {
    const tab = makeTab('bastion', 'red');
    tab.harness = { name: 'ssh', program: 'ssh', ptyId: 'pty-1', status: 'running' };
    const managers = makeManagers({ tab: { tabs: [tab] } } as unknown as Partial<Managers>);

    const outcome = closeConnection('ssh', 'bastion', managers, 'main');

    expect(managers.pty.kill).toHaveBeenCalledWith('pty-1');
    expect(outcome).toEqual({ closed: true, text: 'Closed connection ssh:bastion.' });
  });

  it('closes an ssh connection found by destination', () => {
    const tab = makeTab('bastion', 'red');
    tab.harness = { name: 'ssh', program: 'ssh', ptyId: 'pty-2', status: 'running', destination: 'host.example.com' };
    const managers = makeManagers({ tab: { tabs: [tab] } } as unknown as Partial<Managers>);

    const outcome = closeConnection('ssh', 'host.example.com', managers, 'main');

    expect(managers.pty.kill).toHaveBeenCalledWith('pty-2');
    expect(outcome).toEqual({ closed: true, text: 'Closed connection ssh:host.example.com.' });
  });

  it('reports when there is no matching ssh connection', () => {
    const managers = makeManagers({ tab: { tabs: [] }, remote: { close: vi.fn(() => false) } } as unknown as Partial<Managers>);

    const outcome = closeConnection('ssh', 'unknown-host', managers, 'main');

    expect(outcome).toEqual({ closed: false, text: 'No open connection ssh:unknown-host.' });
  });

  // A remote tab's `ssh:` row names the channel it runs over, not an ssh tab — killing that channel
  // is what closes the tab.
  it('closes a remote tab\'s channel found by tab label', () => {
    const tab = makeTab('claude', 'red');
    tab.remote = { address: 'admin@devbox:/srv/proj', host: 'devbox' };
    const close = vi.fn(() => true);
    const managers = makeManagers({ tab: { tabs: [tab] }, remote: { close } } as unknown as Partial<Managers>);

    const outcome = closeConnection('ssh', 'claude', managers, 'main');

    expect(close).toHaveBeenCalledWith('claude');
    expect(outcome).toEqual({ closed: true, text: 'Closed connection ssh:claude.' });
  });

  it('closes a remote tab\'s channel found by the address it was launched with', () => {
    const tab = makeTab('claude', 'red');
    tab.remote = { address: 'admin@devbox:/srv/proj', host: 'devbox' };
    const close = vi.fn(() => true);
    const managers = makeManagers({ tab: { tabs: [tab] }, remote: { close } } as unknown as Partial<Managers>);

    const outcome = closeConnection('ssh', 'admin@devbox:/srv/proj', managers, 'main');

    expect(close).toHaveBeenCalledWith('claude');
    expect(outcome).toEqual({ closed: true, text: 'Closed connection ssh:admin@devbox:/srv/proj.' });
  });

  it('closes a tab\'s terminal by its program name', () => {
    const killTerminal = vi.fn(() => true);
    const managers = makeManagers({ pty: { kill: vi.fn(), killTerminal } } as unknown as Partial<Managers>);

    const outcome = closeConnection('terminal', 'vim', managers, 'main');

    expect(killTerminal).toHaveBeenCalledWith('main', 'vim');
    expect(outcome).toEqual({ closed: true, text: 'Closed connection terminal:vim.' });
  });

  it('reports when the tab has no terminal running that program', () => {
    const managers = makeManagers();

    const outcome = closeConnection('terminal', 'vim', managers, 'main');

    expect(outcome).toEqual({ closed: false, text: 'No open connection terminal:vim.' });
  });
});
