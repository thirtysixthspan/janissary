import type { RemoteAddress } from '../remote/address.js';
import type { RemoteResume } from '../remote/resume.js';
import type { RemoteNameRetry } from '../launch-name/fail-remote.js';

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
  model?: string;
  effort?: string;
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
}
