import { MEMORY_LOOKUP_GUIDANCE, MEMORY_STORE_GUIDANCE } from '../memory/tool.js';

export const WEB_STARTUP_SENTENCE = 'Use `web` with action `search` to search the public web or action `fetch` to read a public page.';

export const TTS_STARTUP_SENTENCE = 'Use `tts` with action `text` or `file` to speak text into a WAV or MP3 file in your workspace; it answers with the written path and duration and never plays audio.';

export const MCP_INSTRUCTIONS = [
  'Janissary MCP server.',
  'Use `question` to ask the human, passing your tab label from JANISSARY_TAB.',
  MEMORY_STORE_GUIDANCE,
  MEMORY_LOOKUP_GUIDANCE,
  'When you learn something another agent could reuse, such as a file or symbol location, a constraint, a decision and its reason, an approach that failed, or a verification result, record it with action `record` and name the files in `refs`.',
  "A memory's references may have changed since it was written, so check them before relying on it and correct it with action `update`.",
  'Use `open` to show a file from your harness in a local editor tab; images, video and audio open in their own tabs and video and audio start playing; pass `path` as a literal file path, with wildcard characters kept as part of the name.',
  'Use `edit` the same way with a literal `path` and an optional 1-based `line`; the editor saves back to your harness.',
  'Use `harness` to delegate work: `launch` starts a child, `list` and `status` show runs, `result` reads one, `send` follows up, `answer` replies to its question, and `cancel` stops it; a child reports with `progress` and hands in its result with `complete`.',
  'A delegated child asks its caller with `question` and `audience` `caller`; the caller answers with the `harness` action `answer`, naming the pending `questionId`.',
  'Read `models://catalog`, or `models://catalog/<harness>` for one harness, to choose a `model` for `harness` `launch`; a record marked `disabled` is refused.',
  'Pass `role` to `harness` `launch` for a role launch instead of reading `roles://catalog` to choose the `harness`, `model`, and `effort`.',
  WEB_STARTUP_SENTENCE,
  TTS_STARTUP_SENTENCE,
].join(' ');
