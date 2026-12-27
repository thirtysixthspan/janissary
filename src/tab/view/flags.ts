import type { Tab } from '../types.js';

// The metadata row's animated provisioning flag, in the workspace flag's place so the box replaces it
// once provisioning ends. Lit while the tab's workspace is still being provisioned — a harness placeholder with no
// PTY yet, a remote channel with no workspace yet, or a local clone still in flight — and dropped once
// it lands or a harness records why it never will. Derived at view time, so it stops on the same
// broadcast that ends provisioning. See the Metadata row in `product/specs/tabs.md`.
export function provisioningFlag(
  tab: Tab, remoteProvisioning: boolean, workspaceProvisioning?: (dir: string) => boolean,
): string[] {
  if (tab.harness?.provisionError !== undefined) return [];
  const provisioning = tab.harness?.status === 'provisioning' || remoteProvisioning
    || (tab.workspaceDir !== undefined && workspaceProvisioning?.(tab.workspaceDir) === true);
  return provisioning ? ['provisioning'] : [];
}

export function tabFlags(
  tab: Tab, provisioning: string[], remoteConnectedOf?: (label: string) => boolean,
): string[] {
  return [
    ...provisioning,
    ...(provisioning.length === 0 && (tab.workspaceDir || tab.remote) ? ['workspaced'] : []),
    ...autoApproveFlag(tab),
    ...autoResumeFlag(tab),
    ...keepAliveFlag(tab),
    ...browserFlag(tab),
    ...mcpFlag(tab),
    ...memoryFlag(tab, remoteConnectedOf),
  ];
}

// The metadata row's auto-approve flag. `autoApproved` once auto-approve has cleared a permission
// prompt in the tab, which the row lights green; `autoApprove` before then.
function autoApproveFlag(tab: Tab): string[] {
  if (!tab.autoApprove) return [];
  return tab.harness?.autoApproved ? ['autoApproved'] : ['autoApprove'];
}

// The metadata row's auto-resume flag. `autoResuming` while a scheduled resume is waiting, which
// the row lights green; `autoResume` while merely armed and again once the resume has been typed in.
function autoResumeFlag(tab: Tab): string[] {
  if (!tab.autoResume) return [];
  return tab.harness?.autoResumeState === 'scheduled' ? ['autoResuming'] : ['autoResume'];
}

// The metadata row's keep-alive flag. `keepAliveActive` while keep-alive is counting down or
// being answered, which the row lights green; `keepAlive` in each other state.
function keepAliveFlag(tab: Tab): string[] {
  if (tab.harness?.keepAlive === undefined) return [];
  return tab.harness.keepAlive.state === 'active' ? ['keepAliveActive'] : ['keepAlive'];
}

// The metadata row's browser flag. `browserInUse` while a browser is running behind the tab's
// endpoint, whichever start brought it up — a fresh one after a death included. Otherwise it reports
// the tab's launch: `tab.browser` is set from `-b` at spawn and left set afterwards, so a `-b` tab
// shows `browser` before any browser exists and again once a browser is reported gone — the notification, not the flag, carries the death. See the Metadata row in
// `product/specs/tabs.md`.
function browserFlag(tab: Tab): string[] {
  if (!tab.browser) return [];
  return tab.harness?.browserRunning ? ['browserInUse'] : ['browser'];
}

// The metadata row's MCP flag. `mcpInUse` once the harness first asks a question, left set for
// the tab's life; otherwise it reports the launch: `tab.mcp` is set when the tab was launched with
// MCP config. See the Metadata row in `product/specs/tabs.md`.
function mcpFlag(tab: Tab): string[] {
  if (!tab.mcp) return [];
  return tab.harness?.mcpUsed ? ['mcpInUse'] : ['mcp'];
}

// The metadata row's memory flag. `memory` for a tab with no retained local id and for a ready local
// store; `memoryAbsent` until a valid memory action publishes readiness for a local store. See the
// Metadata row in `product/specs/tabs.md`.
function memoryFlag(tab: Tab, remoteConnectedOf?: (label: string) => boolean): string[] {
  if (!tab.memory) return [];
  if (tab.remote !== undefined && remoteConnectedOf !== undefined) {
    if (!remoteConnectedOf(tab.label)) return ['memoryDisconnected'];
    return tab.memoryReady && tab.memoryStoreId !== undefined ? ['memory'] : ['memoryAbsent'];
  }
  if (tab.memoryStoreId === undefined) return ['memory'];
  return tab.memoryReady ? ['memory'] : ['memoryAbsent'];
}
