import { z } from 'zod';
import { MEMORY_DESCRIPTION, memoryInputSchema } from '../memory/tool.js';
import { validateMemoryArgs } from '../memory/validate.js';
import { lenient } from './lenient.js';
import {
  EDIT_DESCRIPTION,
  EDIT_TOOL,
  OPEN_DESCRIPTION,
  OPEN_TOOL,
  editInputSchema,
  openInputSchema,
  validateEditArgs,
  validateOpenArgs,
} from './file-tools.js';
import { validateQuestionArgs } from './question-tool.js';
import { TTS_DESCRIPTION, TTS_TOOL, ttsInputSchema, validateTtsArgs } from './tts-tool.js';
import { WEB_DESCRIPTION, WEB_TOOL, validateWebArgs, webInputSchema } from './web-tool.js';
import {
  HARNESS_ACTIONS,
  HARNESS_DESCRIPTION,
  HARNESS_TOOL,
  validateHarnessArgs,
} from '../harness/delegation/tool.js';
import { MAX_RESULT_WAIT_MS } from '../harness/delegation/run-wait.js';

export type ToolResult = { text: string; isError: boolean; structuredContent?: Record<string, unknown> };

export type ToolIdentity = { sourceId: string; incarnation?: string };

export type ToolExecutor = (
  name: string,
  args: Record<string, unknown>,
  signal: AbortSignal,
  identity?: ToolIdentity,
) => Promise<ToolResult>;

export type TypedToolExecutor<A> = (
  name: string,
  args: A,
  signal: AbortSignal,
  identity?: ToolIdentity,
) => Promise<ToolResult>;

const choiceOptionSchema = z.object({
  label: z.string().describe('The exact text shown on the option.'),
  description: z.string().optional().describe('Optional short text shown beneath the label.'),
});

const QUESTION_TEXT_GUIDANCE = 'Include only the question and any context needed to answer it. Omit directions for using panel controls.';

export const questionInputSchema = z.object({
  tab: z.string().describe(
    'The label of the harness tab asking the question; read it from the JANISSARY_TAB environment variable.',
  ),
  kind: lenient(z.enum(['ask', 'approve', 'choose', 'pick'])).optional().describe(
    'The kind of question and answer expected; a batch omits it.',
  ),
  question: lenient(z.string()).optional().describe(
    `The non-empty question shown in the panel. ${QUESTION_TEXT_GUIDANCE}`,
  ),
  questions: lenient(z.array(z.unknown())).optional().describe(
    `For a batch, a list of flat {id, kind, question, options?, defaultOption?, defaultOptions?, max?} items used instead of kind and question. For each item: ${QUESTION_TEXT_GUIDANCE}`,
  ),
  options: z.union([z.array(z.string()), z.array(choiceOptionSchema)]).optional().describe(
    'For ask and approve, a list of strings. For choose and pick, a list of {label, description?} objects.',
  ),
  defaultOption: z.string().optional().describe(
    'For choose only, the exact label of one option to preselect.',
  ),
  defaultOptions: z.array(z.string()).optional().describe(
    'For pick only, the exact labels of options to preselect.',
  ),
  max: z.number().int().min(1).optional().describe(
    'For pick only, the whole number of labels that may be checked at most.',
  ),
  audience: lenient(z.enum(['caller'])).optional().describe(
    'Omit for the human panel. Use "caller" from a delegated child to ask the harness that launched this tab instead.',
  ),
});

export const harnessInputSchema = z.object({
  action: lenient(z.enum(HARNESS_ACTIONS)).describe(`Required. One of ${HARNESS_ACTIONS.join(', ')}.`),
  harness: lenient(z.string()).optional().describe('For launch, the child harness: claude, opencode, or codex.'),
  role: lenient(z.string()).optional().describe('For launch, the role to launch by instead of harness, model, and effort.'),
  context: lenient(z.string()).optional().describe('For launch, optional context submitted with the task.'),
  command: lenient(z.string()).optional().describe('For launch, the task for the child. Required and nonblank.'),
  model: lenient(z.string()).optional().describe('For launch, the child model.'),
  effort: lenient(z.string()).optional().describe(
    'For launch, the child effort: a reasoning level for Claude and Codex, or an OpenCode model variant only when the launching surface can validate it.',
  ),
  memoryId: lenient(z.string()).optional().describe('For launch, the memory store id the child shares.'),
  timeoutMs: lenient(z.number()).optional().describe('For launch, the deadline in milliseconds, at most 24 hours.'),
  requestId: lenient(z.string()).optional().describe(
    'For launch, the caller request id: a retry with the same arguments returns the original receipt, while different arguments under the same id are refused as request_conflict.',
  ),
  events: lenient(z.boolean()).optional().describe(
    'For launch, whether the run writes started, blocked, resumed, progress, and terminal event prompts into your terminal. Defaults to true; pass false when you will read the outcome with result or status.',
  ),
  keepAlive: lenient(z.number()).optional().describe('For launch, the keep-alive interval in minutes (whole number, 1 or more).'),
  keepAliveLimit: lenient(z.number()).optional().describe('For launch, the keep-alive limit in minutes (whole number, 1 or more); requires keepAlive.'),
  runId: lenient(z.string()).optional().describe('For every action except launch and list, the run to address.'),
  message: lenient(z.string()).optional().describe('For send and progress, the text to deliver or record.'),
  questionId: lenient(z.string()).optional().describe('For answer, the pending question being answered.'),
  answer: lenient(z.string()).optional().describe('For answer and complete, the answer text.'),
  waitMs: lenient(z.number()).optional().describe(`For result, how long to wait, 0 to ${MAX_RESULT_WAIT_MS} milliseconds.`),
});

export type ToolDefinition = {
  name: string;
  description: string;
  inputSchema: z.ZodTypeAny;
  validate: (args: Record<string, unknown>) => (Record<string, unknown> & { error?: never }) | { error: string };
};

export const QUESTION_TOOL = 'question';
export const MEMORY_TOOL = 'memory';

export const unknownToolError = (tool: string): string => `Unknown MCP tool "${tool}".`;

export const TOOLS: readonly ToolDefinition[] = [
  {
    name: QUESTION_TOOL,
    description: [
      'Ask the human a question in a tab and wait for the answer.',
      'Pass tab as your own harness tab label, read from the JANISSARY_TAB environment variable, so the question opens on your tab.',
      `For a single question or each item in a batch: ${QUESTION_TEXT_GUIDANCE}`,
      'kind is one of ask (typed answer), approve (one click on a plain option), choose (one described option), or pick (several described options).',
      'ask example: {"tab":"opencode","kind":"ask","question":"What should the plan focus on?","options":["Performance","Simplicity"]}',
      'approve example: {"tab":"opencode","kind":"approve","question":"Which implementation approach should we use?","options":["Incremental rollout","Full rewrite","Extend existing code","Spike first"]}',
      'choose example: {"tab":"opencode","kind":"choose","question":"Which approach should we take?","options":[{"label":"Incremental rollout","description":"Ship in small steps"},{"label":"Full rewrite","description":"Replace in one pass"}],"defaultOption":"Incremental rollout"}',
      'pick example: {"tab":"opencode","kind":"pick","question":"Which sections should the plan cover?","options":[{"label":"Intro"},{"label":"Conclusion"},{"label":"Tests"}],"defaultOptions":["Intro"],"max":2}',
      'For ask, options is an optional list of strings and the answer is typed text.',
      'For approve, options is a list of strings and the answer is the chosen label.',
      'For choose, options is a list of {label, description?} objects, defaultOption names one of those labels exactly, and the answer is the chosen label or typed text.',
      'For pick, options uses the same objects, defaultOptions lists labels to preselect, max is a whole number capping how many can be checked, and the answer is compact JSON such as ["Intro","Conclusion"] or typed plain text.',
      'For choose and pick, a "Type your own answer" option is added automatically; do not add your own "Other" or "Type your own answer" option.',
      'Omit directions to select "Type your own answer" from the question text.',
      'Omit audience for the human panel; a delegated child passes audience "caller" to ask the harness that launched it.',
      'Cancel in the panel returns Question cancelled.',
      'For a batch, pass questions, a list of {id, kind, question, options?, defaultOption?, defaultOptions?, max?} items, instead of kind and question; the answer is compact JSON object text keyed by id.',
    ].join('\n'),
    inputSchema: questionInputSchema,
    validate: validateQuestionArgs,
  },
  {
    name: MEMORY_TOOL,
    description: MEMORY_DESCRIPTION,
    inputSchema: memoryInputSchema,
    validate: validateMemoryArgs,
  },
  {
    name: WEB_TOOL,
    description: WEB_DESCRIPTION,
    inputSchema: webInputSchema,
    validate: validateWebArgs,
  },
  {
    name: TTS_TOOL,
    description: TTS_DESCRIPTION,
    inputSchema: ttsInputSchema,
    validate: validateTtsArgs,
  },
  {
    name: OPEN_TOOL,
    description: OPEN_DESCRIPTION,
    inputSchema: openInputSchema,
    validate: validateOpenArgs,
  },
  {
    name: EDIT_TOOL,
    description: EDIT_DESCRIPTION,
    inputSchema: editInputSchema,
    validate: validateEditArgs,
  },
  {
    name: HARNESS_TOOL,
    description: HARNESS_DESCRIPTION,
    inputSchema: harnessInputSchema,
    validate: validateHarnessArgs,
  },
];
