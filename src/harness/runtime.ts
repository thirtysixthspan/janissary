import type { HarnessAutoApprover } from './auto/approve.js';
import type { HarnessAutoResumer } from './auto/resume.js';
import type { HarnessRecorder } from './recorder.js';
import type { HarnessScreenReader } from './screen.js';
import type { HarnessTranscriptTailer } from './transcript/tailer.js';
import type { KeepAliveHandle } from './keep/alive/index.js';
import type { E2EBrowserHandle } from '../browser/e2e/server.js';

// Owns every observer attached to one terminal PTY, and every other per-PTY resource the tab
// acquired at spawn. Keeping them together makes exit, tab close, and manager shutdown use the same
// cleanup path as new per-PTY resources are added. The browser is the first member that is not an
// observer: closing a `-b` tab reaches `TerminalRuntimeManager.closeTab` in the tab-close walk,
// which disposes this, stops the guard, kills the child, and removes the browser workspace. A PTY
// that exits on its own gets here through its exit event instead. Disposing is idempotent, so a
// local tab's exit event arriving after its close is harmless.
export class HarnessRuntime {
  private disposed = false;

  constructor(
    // Undefined for a remote harness tab: gate-detection, auto-approve, and busy status all run
    // server-side for those now (decision 14 of the auto-accept-while-detached plan), so there is no
    // local screen reader to build one against.
    readonly reader?: HarnessScreenReader,
    readonly recorder?: HarnessRecorder,
    readonly tailer?: HarnessTranscriptTailer,
    readonly autoApprover?: HarnessAutoApprover,
    readonly autoResumer?: HarnessAutoResumer,
    readonly browser?: E2EBrowserHandle,
    readonly keepAlive?: KeepAliveHandle,
  ) {}

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.keepAlive?.dispose();
    this.reader?.dispose();
    this.recorder?.dispose();
    this.tailer?.dispose();
    this.browser?.close();
  }
}
