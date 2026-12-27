import type { Tab } from '../types.js';

// The tab's recording facts as a view carries them, each omitted rather than sent empty or false.
export function recordingFields(tab: Tab): { recording?: string; recordingOff?: true } {
  return {
    ...(tab.recording !== undefined && { recording: tab.recording }),
    ...(tab.recordingOff === true && { recordingOff: true }),
  };
}

// A harness payload's own facts. Openability is supplied from the tab record rather than derived
// from the memory flag, which lights for a resumed harness that retained no store.
export function harnessFields(
  recorded: ReturnType<typeof recordingFields>,
  memoryOpenable?: boolean,
): { recording?: string; recordingOff?: true; memoryOpenable?: boolean } {
  return {
    ...recorded,
    ...(memoryOpenable !== undefined && { memoryOpenable }),
  };
}
