import { MEMORY_STORE_GUIDANCE } from '../memory/tool.js';

export const WEB_STARTUP_SENTENCE = 'Use `web` with action `search` to search the public web or action `fetch` to read a public page.';

export const MCP_INSTRUCTIONS = [
  'Janissary MCP server.',
  'Use `question` to ask the human, passing your tab label from JANISSARY_TAB.',
  MEMORY_STORE_GUIDANCE,
  'When you have the store ID, search that store with `memory` before exploring the repository.',
  'When you learn something another agent could reuse, such as a file or symbol location, a constraint, a decision and its reason, an approach that failed, or a verification result, record it with action `record` and name the files in `refs`.',
  "A memory's references may have changed since it was written, so check them before relying on it and correct it with action `update`.",
  WEB_STARTUP_SENTENCE,
].join(' ');
