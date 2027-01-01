import { z } from 'zod';

const byName = z.object({ name: z.string() });

export const MONITOR_SCHEMAS = {
  // Run a monitor suggestion's command in the tab the suggestion is about. The
  // suggestion stays in the feed.
  runSuggestion: z.object({ id: z.string() }),
  // Rate a suggestion 👍/👎; feedback reaches the monitoring AI on its next batch and
  // the suggestion is removed from the feed (either direction).
  rateSuggestion: z.object({ id: z.string(), up: z.boolean() }),
  // Reset a monitor's reporting tab to just its persona context (discards accumulated
  // conversation on its dedicated ACP session).
  resetMonitorContext: byName,
  // Open a point-in-time snapshot of a monitor's accumulated ACP context in an editor tab.
  monitorContextSnapshot: byName,
};
