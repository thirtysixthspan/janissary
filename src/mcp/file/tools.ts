import { z } from 'zod';

export const OPEN_TOOL = 'open';
export const EDIT_TOOL = 'edit';

export const OPEN_DESCRIPTION = [
  'Open a file in an editor tab; images, video and audio open in their own tabs and video and audio start playing.',
  'Pass path as a literal file path; wildcard characters stay in the name and are never expanded into a list of files.',
  'open example: {"path":"notes.md"}',
].join('\n');

export const EDIT_DESCRIPTION = [
  'Open a file in an editor tab at a chosen line.',
  'Pass path as a literal file path; wildcard characters stay in the name and are never expanded into a list of files.',
  'line is optional and 1-based; when given it must be a positive whole number.',
  'edit example: {"path":"notes.md","line":12}',
].join('\n');

const PATH_DESCRIPTION = 'Required. A literal file path kept verbatim: * and ? are filename characters, not wildcards.';
const PATH_ERROR = 'path must be a non-empty string.';
const LINE_ERROR = 'line must be a positive whole number.';

function isSafeLine(line: unknown): line is number {
  return typeof line === 'number' && Number.isSafeInteger(line) && line >= 1;
}

export const openInputSchema = z.object({
  path: z.string().min(1).describe(PATH_DESCRIPTION),
});

export const editInputSchema = z.object({
  path: z.string().min(1).describe(PATH_DESCRIPTION),
  line: z.number().refine(isSafeLine, LINE_ERROR).optional().describe('Optional 1-based target line; a positive whole number when given.'),
});

export type OpenArgs = { path: string };
export type EditArgs = { path: string; line?: number };

type Args = Record<string, unknown>;
type Refusal = { error: string };

function readPath(args: Args): string | Refusal {
  const { path } = args;
  return typeof path === 'string' && path.length > 0 ? path : { error: PATH_ERROR };
}

export function validateOpenArgs(args: Args): OpenArgs | Refusal {
  const path = readPath(args);
  return typeof path === 'string' ? { path } : path;
}

export function validateEditArgs(args: Args): EditArgs | Refusal {
  const path = readPath(args);
  if (typeof path !== 'string') return path;
  const { line } = args;
  if (line === undefined) return { path };
  if (!isSafeLine(line)) return { error: LINE_ERROR };
  return { path, line };
}
