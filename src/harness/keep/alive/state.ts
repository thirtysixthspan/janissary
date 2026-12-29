import { messageBus } from '../../../bus.js';
import type { Managers } from '../../../managers.js';
import type { KeepAliveState } from './setting.js';

// The only writer of a harness tab's keep-alive state after creation, modeled on
// `reportAutoResumeScheduled` in `auto-resume-state.ts`, with one adaptation: a tab carrying no
// keep-alive field is left alone, because a state without its setting must never be created.
// The setting half is never touched here, and neither caller reaching this setter should reach
// into the tab directly.
export function reportKeepAliveState(managers: Managers, label: string, state: KeepAliveState): void {
  const tab = managers.tab.harnessTab(label);
  if (!tab || tab.harness.keepAlive === undefined || tab.harness.keepAlive.state === state) return;
  tab.harness.keepAlive.state = state;
  messageBus.emit('state', { type: 'dirty' });
}
