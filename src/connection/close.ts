import { messageBus } from '../bus.js';
import { SHELL_NAME } from '../shell/manager.js';
import { knownRoleSettings } from '../acp/ask-role.js';
import type { Managers } from '../managers.js';
import type { CloseOutcome, ConnectionKind } from './types.js';
import type { AcpRole } from '../acp/role.js';

// Match `<id>` against a remote tab's label first, then against the address it was launched with —
// the same label-before-identity order `ssh:` rows on real ssh tabs use.
function closeRemoteChannel(managers: Managers, id: string): boolean {
  const tabs = managers.tab.tabs;
  const tab = tabs.find((t) => t.remote && t.label === id) ?? tabs.find((t) => t.remote?.address === id);
  return tab !== undefined && managers.remote.close(tab.label);
}

function coreAcpTarget(id: string, root: string): { role: AcpRole; suffix?: string } {
  const separator = id.indexOf(':');
  const name = separator === -1 ? id : id.slice(0, separator);
  if (knownRoleSettings(root, name) !== undefined) {
    return separator === -1 ? { role: name } : { role: name, suffix: id.slice(separator + 1) };
  }
  return { role: 'ask', suffix: id };
}

// Monitors keep priority over the role-qualified core-session aliases. The core fallback accepts any
// ask id, so a session still connecting can still be closed.
function closeAcp(managers: Managers, label: string, id: string): CloseOutcome {
  if (managers.monitor.stop(label, id)) {
    messageBus.emit('state', { type: 'dirty' });
    return { closed: true, text: `Closed connection acp:${id}.` };
  }
  const target = coreAcpTarget(id, managers.tab.launchDir);
  const model = managers.acp.label(label, target.role);
  const name = model === undefined
    ? (target.suffix === undefined ? target.role : `${target.role}:${target.suffix}`)
    : `${target.role}:${model}`;
  if (managers.acp.close(label, undefined, target.role)) {
    messageBus.emit('state', { type: 'dirty' });
    return { closed: true, text: `Closed connection acp:${name}.` };
  }
  return { closed: false, text: `No open connection acp:${id}.` };
}

function closeSsh(managers: Managers, id: string): CloseOutcome {
  const tabs = managers.tab.tabs;
  const tab = tabs.find((t) => t.harness?.name === 'ssh' && t.label === id)
    ?? tabs.find((t) => t.harness?.name === 'ssh' && t.harness.destination === id);
  if (tab?.harness) {
    managers.pty.kill(tab.harness.ptyId);
    return { closed: true, text: `Closed connection ssh:${id}.` };
  }
  // A remote tab's `ssh:` row names the channel it runs over, not an ssh tab. Killing that channel
  // closes the tab, which is the whole point of the row being separately closable.
  if (closeRemoteChannel(managers, id)) return { closed: true, text: `Closed connection ssh:${id}.` };
  return { closed: false, text: `No open connection ssh:${id}.` };
}

// Every kind but `browser`, whose window close is asynchronous and runs from
// `ConnectionManager.closeTarget` through the connections plugin command.
export function closeConnection(
  kind: Exclude<ConnectionKind, 'browser'>,
  id: string,
  managers: Managers,
  label: string,
): CloseOutcome {
  switch (kind) {
  case 'sqlite': {
    const closed = managers.database.close(id);
    return { closed, text: closed ? `Closed connection sqlite:${id}.` : `No open connection sqlite:${id}.` };
  }
  case 'shell': {
    return managers.shell.close(label)
      ? { closed: true, text: `Closed connection shell:${SHELL_NAME}.` }
      : { closed: false, text: `No open connection shell:${id}.` };
  }
  case 'acp': {
    return closeAcp(managers, label, id);
  }
  case 'ssh': {
    return closeSsh(managers, id);
  }
  case 'terminal': {
    // The PTY's exit then runs the normal exit path, which ends an inline card or closes a harness tab.
    const closed = managers.pty.killTerminal(label, id);
    return { closed, text: closed ? `Closed connection terminal:${id}.` : `No open connection terminal:${id}.` };
  }
  }
}
