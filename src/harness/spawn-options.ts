import type { RemoteAddress } from '../remote/address.js';
import type { RemoteChannel } from '../remote/channel/index.js';
import type { RemoteResume } from '../remote/resume.js';
import type { RemoteNameRetry } from '../launch-name/fail-remote.js';
import type { CenterPane } from '../tab/types.js';
import type { KeepAliveSetting } from './keep-alive-setting.js';

// The full set of decisions a harness tab is created from, grouped into one object so
// `HarnessManager`'s launch paths (`open` and `attachRemote`) name every field instead of
// repeating a long positional list — several fields share a type, so a transposition in one of the
// lists would otherwise compile silently.
export interface SpawnTabOptions {
  name: string;
  label: string;
  cwd: string;
  workspaceDir: string | undefined;
  workspaceCancel?: () => void;
  offline: boolean;
  group: number;
  groupName?: string;
  groupColor: string;
  dotColor: string;
  autoApprove: boolean;
  // --auto-resume/--no-auto-resume: recognize a subscription-limit screen and schedule the resume
  // itself. On by default for a harness whose limit screen is recognized.
  autoResume: boolean;
  // `-b`/`--browser`: start a headless Chromium for this tab behind a protocol guard and inject the
  // two variables the harness drives it through. Owned by the tab's `HarnessRuntime`, so it is
  // stopped by the same disposal the reader and recorder go through.
  browser: boolean;
  // The `--no-mcp` opt-out from the parser. On an attach that adopts a recorded process
  // (`resumePtyId` set), it is instead the far harness's recorded MCP launch, taken as is.
  mcp?: boolean;
  // The scoped credential recorded for this harness on a remote launch. On an adopt it is
  // registered again instead of a new value being minted, so the harness's own value keeps working.
  mcpScope?: string;
  // The `--no-memory` opt-out from the parser. On an attach that adopts a recorded process
  // (`resumePtyId` set), it is instead the far harness's recorded memory flag, taken as is.
  memory?: boolean;
  // Set for a delegated child whose caller supplied a memory store id: the MCP launch carries
  // exactly this id instead of minting one. Absent for an ordinary launch.
  memoryId?: string;
  model?: string;
  effort?: string;
  keepAlive?: KeepAliveSetting;
  // The role named at launch, when this tab came from a role launch. Display only: the metadata
  // row's leading chip reads it ahead of model and effort.
  role?: string;
  // The OpenCode session created for a delegated launch before its TUI spawns, attached to
  // that TUI with `-s` so selection can address it before any prompt is submitted.
  openCodeSessionId?: string;
  // Set only for a workspace clone still in flight: the PTY spawn waits on it.
  ready?: Promise<void>;
  // Set for an `on <address>` launch: the harness runs on another host, `workspaceDir` stays
  // undefined (the clone is the remote's, and so is its cleanup), and the PTY is a remote session.
  remote?: RemoteAddress;
  // Set when this launch is really an attach to a peer that is already running the harness: the
  // channel asks to attach instead of asking for a clone, and the PTY adopts the recorded spawn id
  // rather than minting a new one, so it binds to the process already out there.
  resume?: RemoteResume;
  // The spawn id the far side already knows this process by. Only meaningful alongside `resume`.
  resumePtyId?: string;
  // Set for a fresh `on <address>` launch: who launched it, whether its name was typed, the labels
  // tried so far, and how to relaunch under the next one, so a host's label refusal is reported to
  // the right tab or, for a default name, retried. Never set for an attach.
  nameRetry?: RemoteNameRetry;
  // Set for a delegated child: the tab still opens in its caller's group and provisions like any
  // other, but it never takes the active tab or keyboard focus, and it reports its identities and
  // terminal edges to the run that owns it instead.
  background?: BackgroundLaunch;
  parentIncarnation?: string;
  pane?: CenterPane;
  // Set for the caller-side projection of a delegated child already running on the peer: the tab
  // adopts that process id as its PTY through this existing channel, so no second SSH connection
  // is opened and no workspace is provisioned again.
  projection?: { channel: RemoteChannel; processId: string };
}

// The identity and terminal edges a delegated launch reports to the run that owns it. A successful
// launch reports `tab` then `started`; a failed one reports `tab` then `provisioning-failed`. A
// launch the harness refuses before creating a tab reports `refused` alone. A person closing the tab
// reports `closed`, and a PTY exit with no close reports `exited`. The run latches the first
// terminal edge, so a close after settlement changes nothing.
export type HarnessLaunchOutcome =
  | Readonly<{ type: 'tab'; label: string }>
  | Readonly<{ type: 'started'; label: string; ptyId: string; sessionId?: string }>
  | Readonly<{ type: 'provisioning-failed'; label: string; message: string; error: unknown }>
  | Readonly<{ type: 'refused'; message: string }>
  | Readonly<{ type: 'closed'; label: string }>
  | Readonly<{ type: 'exited'; label: string }>;

export type BackgroundLaunch = Readonly<{ report: (outcome: HarnessLaunchOutcome) => void }>;
