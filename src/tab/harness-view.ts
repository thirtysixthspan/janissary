import type { KeepAliveSetting, KeepAliveState } from '../harness/keep-alive-setting.js';

// An in-app file view mounted in a tab instead of the agent transcript/command-line body. A tab
// opened by a bundled plugin (`open <image>`, `open <video>`) uses `view: 'plugin'` and carries a
// `plugin` record; tabs without a view payload leave `view` undefined.
// Full-tab AI coding harness view (opened via `harness <name>`); the body is a live PTY terminal.
// An ssh tab (opened via `ssh <destination>`) reuses this same shape, recognized by
// `name === 'ssh'`: `destination` carries the connection identity for the connections panel.
export type HarnessView = {
  name: string; program: string; ptyId: string; status: 'running' | 'exited' | 'provisioning'; exitCode?: number;
  destination?: string; model?: string; effort?: string;
  // The role this tab was launched with, in its stored spelling, when the launch named a role
  // instead of a harness. The metadata row's leading chip reads it ahead of model and effort.
  role?: string;
  // Set only on an ssh tab opened from a saved host: the name the host was stored under. The
  // connections panel shows this saved name as the ssh connection's display text (see sshEntry in
  // src/connection/catalog.ts); the real destination stays on `destination` for close and list output.
  hostName?: string;
  // This tab's asciicast recording, mirrored from `Tab.recording` so the harness-view payload is the
  // whole of what its row renders. Absent until the session has produced output.
  recording?: string;
  // Mirrored from `Tab.recordingOff`: this tab will never record, so its flag reads "not recording".
  recordingOff?: true;
  // Set only while this tab retains a store id: the metadata row's Memory flag is a control only
  // then. A harness resumed without the retained id keeps the same lit flag as a picture.
  memoryOpenable?: boolean;
  // Set only on an ssh tab: the non-destination tokens of the original `ssh …` invocation.
  sshOptions?: string[];
  // Set only when a `-w` launch's workspace clone fails; the tab closes shortly after.
  provisionError?: string;
  // Set while a browser is running behind a `-b` tab's endpoint: raised when one comes up and
  // listens, cleared when one is reported gone. It is what tells a browser in use apart from an
  // endpoint nothing has connected to yet, which the metadata row's browser flag reads.
  browserRunning?: boolean;
  // Set once the harness first asks a question, and left set for the tab's life: it lights the
  // metadata row's MCP flag green.
  mcpUsed?: boolean;
  // Set once auto-approve has injected an approval into a `-y` tab's permission prompt, local or
  // remote, and left set for the tab's life: it lights the metadata row's auto-approve flag green.
  autoApproved?: boolean;
  // Where an auto-resume tab is in its own lifecycle: absent while merely armed, `scheduled` once a
  // usage limit has been recognized and a resume is waiting, `resumed` once that resume has been
  // typed in. The metadata row's flag reads `Auto-resume` armed or resumed, and green
  // `Auto-resuming` in between.
  autoResumeState?: 'scheduled' | 'resumed';
  // The keep-alive setting and where it is in its lifecycle: absent on a tab launched without
  // one, `waiting` from creation until the first real turn ends. The setting half is set at
  // launch only; the state half changes only through `reportKeepAliveState`.
  keepAlive?: { setting: KeepAliveSetting; state: KeepAliveState };
  // Set when the remote session behind this tab has ended, carrying the line that says so. It rides
  // the view rather than the tab's log or terminal — a harness tab's body is its PTY, so a line
  // written into the transcript would never be seen and one written into the terminal would be
  // painted over by the harness's next repaint.
  // Two readers: `HarnessTab` in `web/src/harness/HarnessTab.tsx` shows it in place of the ordinary
  // `exited` status, and `wireControllerEvents` in `src/controller/events.ts` keeps the tab open
  // when its PTY exits rather than closing it, so the transcript survives to explain what happened.
  // `terminateRemoteSession` in `src/remote/attach.ts` is the only writer of this field or `Tab`'s.
  sessionTerminated?: string;
};
