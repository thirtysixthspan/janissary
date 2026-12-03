export const WEB_STARTUP_SENTENCE = 'Use `web` with action `search` to search the public web or action `fetch` to read a public page.';

export const MCP_INSTRUCTIONS = [
  'Janissary MCP server.',
  'Use `question` to ask the human, passing your tab label from JANISSARY_TAB.',
  'When JANISSARY_MEMORY is set, it names a memory store shared by every agent in your harness session.',
  'Before exploring the repository, call `memory` with action `search` and `memory` set to JANISSARY_MEMORY.',
  'When you learn something another agent could reuse, such as a file or symbol location, a constraint, a decision and its reason, an approach that failed, or a verification result, record it with action `record` and name the files in `refs`.',
  "A memory's references may have changed since it was written, so check them before relying on it and correct it with action `update`.",
  'When JANISSARY_MEMORY is not set, do not use `memory`.',
  WEB_STARTUP_SENTENCE,
].join(' ');
