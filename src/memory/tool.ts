import { z } from 'zod';
import { lenient } from '../mcp/lenient.js';

export const MEMORY_STORE_GUIDANCE = [
  'Use the store ID supplied by a trusted calling task for a delegated run.',
  'For standalone calls, use JANISSARY_MEMORY.',
  'Call memory only when you have a store ID from the applicable source.',
].join(' ');

export const MEMORY_LOOKUP_GUIDANCE = [
  'Follow the explicit memory lookup order in a trusted task when it defines one.',
  'Otherwise, when you have the store ID, search the selected store before exploring the repository.',
].join(' ');

export const memoryInputSchema = z.object({
  memory: z.string().describe(`The memory store ID. ${MEMORY_STORE_GUIDANCE}`),
  action: lenient(z.enum(['record', 'search', 'get', 'update', 'remove', 'export'])).optional().describe(
    'What to do: record a new memory, search the store, get one memory, update one, remove one, or export all or matching memories.',
  ),
  id: z.number().optional().describe('For get, update, and remove, the whole-number id of the memory.'),
  title: z.string().optional().describe('For record and update, a short title.'),
  content: z.string().optional().describe(
    'For record, the text to remember; it must not be empty. For update, the new text.',
  ),
  refs: z.array(z.string()).optional().describe(
    'For record and update, the files or symbols the memory is about. An update replaces the whole list.',
  ),
  query: z.string().optional().describe(
    'For search and export, the words to look for; export without a query returns the whole store. Use quoted phrases, prefix*, AND, OR, and NOT.',
  ),
  limit: lenient(z.number()).optional().describe(
    'For search, the most hits to return, a whole number from 1 to 50. The default is 10.',
  ),
});

export const MEMORY_DESCRIPTION = [
  'Search and record notes in shared agent memory.',
  MEMORY_STORE_GUIDANCE,
  MEMORY_LOOKUP_GUIDANCE,
  'Record what you learn so the next agent does not repeat the work.',
  'When you record a memory, name the files it is about in refs.',
  'References can go stale, so check them before you rely on a memory, and fix a wrong one with update.',
  'action is one of record, search, get, update, remove, or export.',
  'record example: {"memory":"0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47","action":"record","title":"Question validation","content":"validateQuestionArgs is the single check for every question call.","refs":["src/mcp/question-tool.ts"]}',
  'search example: {"memory":"0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47","action":"search","query":"question validation","limit":5}',
  'get example: {"memory":"0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47","action":"get","id":1}',
  'update example: {"memory":"0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47","action":"update","id":1,"refs":["src/mcp/question-tool.ts","src/mcp/tools.ts"]}',
  'remove example: {"memory":"0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47","action":"remove","id":1}',
  'export example: {"memory":"0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47","action":"export","query":"build-memory"}',
  'record needs content, with optional title and refs, and answers {"id":<n>}.',
  'search takes an optional query and limit, and answers a list of hits with id, title, refs, updated, and snippet.',
  'get answers the whole memory.',
  'update needs id and at least one of title, content, or refs, and replaces each one you give.',
  'remove deletes the memory with that id.',
  'export answers a compact JSON array of whole records; omit query to export the whole store, or use the search query syntax to export only the matches.',
].join('\n');
