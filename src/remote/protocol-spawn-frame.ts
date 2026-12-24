import type { KeepAliveSetting } from '../harness/keep-alive-setting.js';

// The `spawn` client frame: one process the far side starts, whether a tab's harness, a PTY
// takeover, an inline terminal card, or a shell tab's persistent shell.
export type RemoteSpawnFrame = {
  type: 'spawn'; id: string; program: string; command: string;
  // How the remote runs it: `pty` for anything a terminal renders (the harness itself, a PTY
  // takeover, an inline terminal card), `pipe` for a shell tab's persistent shell, whose
  // sentinel-delimited protocol would be corrupted by a tty's echo and line discipline.
  mode: 'pty' | 'pipe';
  // The harness name, when this process *is* the tab's harness: the remote uses it to build the
  // harness-specific environment and to start the transcript source for the tab.
  harness?: string;
  // The model and effort the harness was launched with, when given. The far side builds the
  // harness's `JANISSARY_MODEL` and `JANISSARY_EFFORT` from them; an older far side ignores both.
  model?: string; effort?: string;
  cols: number; rows: number; offline?: boolean; agentName?: string;
  // `-b`: start an e2e browser for this process on the remote host. A boolean rather than an
  // endpoint computed here and shipped over, following the shape `offline` and `harness` already
  // use — the remote starts its own guard, its own confined browser, and its own workspace
  // directory, exactly as `harnessEnv`'s doc comment states the general rule.
  browser?: boolean;
  // Whether this harness wants an MCP server. The far side starts its own endpoint for it and
  // publishes that endpoint's own URL and token in the harness environment; `mcpScope` is the
  // harness's own credential, recorded so an adopt can register it again.
  mcp?: boolean; mcpScope?: string;
  // Whether this harness was launched with agent memory on; absence means off.
  memory?: boolean;
  // Whether this harness process should auto-approve its own permission gates on the far side.
  // Meaningful only alongside `harness`; ignored for a plain PTY takeover or inline terminal card.
  autoApprove?: boolean;
  // Whether the far side should recognize a subscription-limit screen on this harness and report
  // it as a `resume-event`. Same shape and same scoping as `autoApprove` above.
  autoResume?: boolean;
  // The harness's keep-alive setting, when launched with one: an interval in whole minutes and an
  // optional limit. The far side keeps the harness's prompt cache warm on its own host.
  keepAlive?: KeepAliveSetting;
  // An interactive zsh for a shell tab. The nonce authenticates its status markers.
  shell?: { nonce: string };
  // Requested working directory for a shell spawn, confined by the remote workspace. A delegated
  // child's spawn names its run clone here too, so the Attach inventory describes where it runs.
  cwd?: string;
  // The shell and argv supplied by a plugin terminal, when it names a launch explicitly.
  launch?: { shell?: string; args?: string[] };
  // Environment overrides supplied by a plugin terminal.
  env?: Record<string, string>;
};
