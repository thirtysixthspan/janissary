import { MEMORY_LOOKUP_GUIDANCE, MEMORY_STORE_GUIDANCE } from '../memory/tool.js';

export const WEB_STARTUP_SENTENCE = 'Use `web` with action `search` to search the public web or action `fetch` to read a public page.';

export const MCP_INSTRUCTIONS = [
  'Janissary MCP server.',
  'Use `question` to ask the human, passing your tab label from JANISSARY_TAB.',
  MEMORY_STORE_GUIDANCE,
  MEMORY_LOOKUP_GUIDANCE,
  'When you learn something another agent could reuse, such as a file or symbol location, a constraint, a decision and its reason, an approach that failed, or a verification result, record it with action `record` and name the files in `refs`.',
  "A memory's references may have changed since it was written, so check them before relying on it and correct it with action `update`.",
  'Use `open` to show a file from your harness in a local editor tab; pass `path` as a literal file path, with wildcard characters kept as part of the name.',
  'Use `edit` the same way with a literal `path` and an optional 1-based `line`; the editor saves back to your harness.',
  WEB_STARTUP_SENTENCE,
].join(' ');
