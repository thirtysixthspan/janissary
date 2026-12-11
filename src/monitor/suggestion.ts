// One AI-monitor suggestion: produced by a persona-primed monitoring ACP session, shown either
// inline in a shell tab's transcript or in the monitor reporting tab's feed.
export type MonitorSuggestion = {
  id: string;
  text: string;
  command?: string;
  timestamp: number;
  persona: string;
  // Whether this tab's core ACP session runs without a tool table, asked for by whichever consumer
  // started it with `{ withoutTools: true }`. It is the tab's own policy rather than a screen or content
  // fact, and it is sticky: a session that dies is replaced by one held to the same rule, and only the
  // tab's own release forgets it, so a recycled label starts on the ordinary policy. In-memory only.
  acpWithoutTools?: boolean;
  // The tab whose activity prompted the suggestion (where "Run" executes).
  about: string;
};

// Marks inline suggestion entries so monitors never feed on their own output.
export const SUGGESTION_PREFIX = '💡';

// Builds the suggestion record delivered to either the owner tab's transcript (inline mode) or
// the persona's reporting tab (external mode).
export function buildSuggestion(
  parsed: { text: string; command?: string },
  personaName: string,
  about: string,
  id: string,
): MonitorSuggestion {
  return { ...parsed, id, timestamp: Date.now(), persona: personaName, about };
}

// Formats an inline-mode suggestion as it's appended to the owner tab's transcript.
export function formatInlineSuggestion(personaName: string, suggestion: MonitorSuggestion): string {
  const command = suggestion.command ? `\n${suggestion.command}` : '';
  return `${SUGGESTION_PREFIX} ${personaName}: ${suggestion.text}${command}`;
}
