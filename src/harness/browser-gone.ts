import { writeBrowserLog } from '../browser/browser-log.js';
import { notify } from '../notifications/index.js';
import { messageBus } from '../bus.js';
import type { Managers } from '../managers.js';

// The tab's browser is gone. The notifications tab carries the report; the tab itself carries
// nothing, apart from losing the running mark that lit its metadata-row browser flag green, so
// the flag falls back to plain on the same update.
//
// Everything the browser said is kept beside that report, in a file the notification line
// links, because the report itself is bounded to a readable tail and a crash trace is
// longer than that bound. Written whether or not the feed is open — unlike an auto-approve
// capture, which is written per approval and would otherwise pile up unread. A death is rare and
// its evidence is the point, the same reasoning that keeps the dead browser's scratch directory.
//
// Split out of `HarnessManager`, which owns launching and wiring, to keep that file under the size
// limit.
export function reportBrowserGone(managers: Managers, label: string, message: string, log?: string): void {
  const logFile = log ? writeBrowserLog(label, Date.now(), log) : undefined;
  notify(managers, 'e2e-browser-gone', label, message, { openFile: logFile });
  const tab = managers.tab.harnessTab(label);
  if (tab) {
    delete tab.harness.browserRunning;
  }
  messageBus.emit('state', { type: 'dirty' });
}
