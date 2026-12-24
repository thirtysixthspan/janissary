import { HARNESS_COMMANDS } from './index.js';
import { HarnessScreenReader } from './screen.js';
import { HarnessRecorder } from './recorder.js';
import { captureWiring } from './capture/wire.js';
import { HarnessRuntime } from './runtime.js';
import { HarnessTranscriptTailer } from './transcript/tailer.js';
import { createTranscriptSource } from './transcript/sources.js';
import { notify } from '../notifications/index.js';
import { getConfig } from '../config.js';
import type { RemoteChannel } from '../remote/channel/index.js';
import type { E2EBrowserHandle } from '../browser/e2e-server.js';
import type { KeepAliveSetting } from './keep-alive-setting.js';
import type { Managers } from '../managers.js';

// Which observers hang off one PTY, and how they are wired together. Split out of `HarnessManager`
// for the same reason `capture/wire.ts` was: the manager decides *that* a PTY gets observers, not
// what they are. The three factories are the three spawn paths — a named harness, an ssh session
// whose PTY `SshManager` spawns itself, and a shell tab whose PTY the `shell` plugin starts from a
// payload factory and the host then adopts onto the label it minted.

// The one thing every recorder here does the same: hand the tab the path of the file it just opened,
// so the tab can name its own recording after the recorder is released at the PTY's exit. A no-op
// for a tab that has gone by the time its first output arrives, which is the ordinary race when a
// session is closed the moment it starts.
function rememberRecording(managers: Managers, label: string): (path: string) => void {
  return (path) => {
    const tab = managers.tab.tabs.find((candidate) => candidate.label === label);
    if (tab) tab.recording = path;
  };
}

export type HarnessObserverOptions = {
  managers: Managers;
  name: string;
  label: string;
  id: string;
  cwd: string;
  autoApprove: boolean;
  autoResume: boolean;
  keepAlive?: KeepAliveSetting;
  channel: RemoteChannel | undefined;
  // The OpenCode session created for a delegated launch before its TUI spawned.
  sessionId?: string;
  // The tab's e2e browser, for a `-b` launch. Not an observer, but a per-PTY resource the runtime
  // owns and disposes on the same path — see the comment on `HarnessRuntime`.
  browser?: E2EBrowserHandle;
};

// The full observer set for a named harness tab: capture wiring (auto-approve plus busy status), a
// screen reader feeding it, an asciicast recorder, and — when the harness has a session record to
// tail — a transcript tailer. A remote tab reads its transcript from the other host's channel
// instead of a local dot directory; everything else is identical, EXCEPT the screen reader and its
// capture wiring, which a remote tab does not get at all: gate-detection, auto-approve, and busy
// status all run server-side for a remote harness now (decision 14 of the auto-accept-while-detached
// plan), fed by the far side's own relayed bytes rather than this tab's — see
// `src/remote/pty-session.ts`'s `onGateEvent`/`onBusyTransition` handlers for where the far side's
// reports land locally instead. A recording failure is reported once in the notifications feed, for
// the same reason an ssh tab's is: a silent gap would defeat the point of an audit recording. The
// recorder and the transcript tailer's file both follow `logEnabled`: with it false no recorder is
// built at all, and the tailer still feeds monitors without writing.
export function harnessRuntime(options: HarnessObserverOptions): HarnessRuntime {
  const { managers, name, label, id, cwd, autoApprove, autoResume, channel } = options;
  const dims = managers.pty.spawnDimensions();
  const capture = channel ? undefined : captureWiring(managers, name, label, id, autoApprove, autoResume, options.keepAlive);
  const reader = channel ? undefined : new HarnessScreenReader(id, dims.cols, dims.rows, capture?.handler);
  const recorder = getConfig().logEnabled
    ? new HarnessRecorder(id, label, HARNESS_COMMANDS[name], dims.cols, dims.rows, () => {
      notify(managers, 'harness-recording-failed', label);
    }, rememberRecording(managers, label))
    : undefined;
  const workspaceDir = managers.tab.tabs.find((tab) => tab.label === label)?.workspaceDir;
  const source = channel
    ? managers.remote.transcriptSource(label, id)
    : createTranscriptSource(name, cwd, Date.now(), workspaceDir, options.sessionId);
  const tailer = source
    ? new HarnessTranscriptTailer(
      label,
      source,
      (error) => { notify(managers, 'transcript-unavailable', label, error); },
      getConfig().logEnabled,
      () => { notify(managers, 'harness-transcript-failed', label); },
    )
    : undefined;
  return new HarnessRuntime(reader, recorder, tailer, capture?.autoApprover, capture?.autoResumer, options.browser, capture?.keepAlive);
}

// The observer pair for an ssh tab: a screen reader (no capture handler — auto-approve and busy
// detection are harness-specific) and a recorder whose asciicast header carries the verbatim
// `ssh …` invocation, so a stray `.cast` names the host it came from. No transcript source and no
// tailer: an ssh tab runs no harness binary and has no session record to tail, which is what keeps
// `transcriptTailer(label)` undefined for it. A recording failure is reported once in the
// notifications feed — a silent gap would defeat the point of an audit recording. With `logEnabled`
// false no recorder is built, and the screen reader runs alone.
export function sshRuntime(managers: Managers, id: string, label: string, command: string): HarnessRuntime {
  const dims = managers.pty.spawnDimensions();
  const reader = new HarnessScreenReader(id, dims.cols, dims.rows);
  const recorder = getConfig().logEnabled
    ? new HarnessRecorder(id, label, command, dims.cols, dims.rows, () => {
      notify(managers, 'ssh-recording-failed', label);
    }, rememberRecording(managers, label))
    : undefined;
  return new HarnessRuntime(reader, recorder);
}

// The observer set for a shell tab: a recorder and nothing else. A shell tab has no screen reader
// to feed and no session record to tail — monitors skip any tab that is not harness-view, and the
// terminal itself is the whole of what the tab shows — so the recorder alone is the whole of its
// observer set, which is also what makes this the smallest of the three factories.
//
// `command` is the shell's own path, which is what tells a shell recording apart from a harness or
// ssh one in the shared recordings directory: all three name a file `<label>-<timestamp>.cast`, and
// the header is what says which kind of session it was. A recording failure is reported once in the
// notifications feed, for the same reason the other two report theirs — a silent gap would defeat
// the point of a recording kept for after the fact.
export function shellRuntime(managers: Managers, id: string, label: string, command: string): HarnessRuntime {
  const dims = managers.pty.spawnDimensions();
  const recorder = new HarnessRecorder(id, label, command, dims.cols, dims.rows, () => {
    notify(managers, 'shell-recording-failed', label);
  }, rememberRecording(managers, label));
  return new HarnessRuntime(undefined, recorder);
}
