import { z } from 'zod';

export type ToolResult = { text: string; isError: boolean };

export type ToolExecutor = (
  name: string,
  args: Record<string, unknown>,
  signal: AbortSignal,
) => Promise<ToolResult>;

export const questionInputSchema = z.object({
  tab: z.string().describe(
    'The label of the harness tab asking the question; read it from the JANISSARY_TAB environment variable.',
  ),
  kind: z.string(),
  question: z.string(),
  options: z.unknown().optional(),
  defaultOption: z.unknown().optional(),
  defaultOptions: z.unknown().optional(),
  max: z.unknown().optional(),
});

export type ToolDefinition = {
  name: string;
  description: string;
  inputSchema: z.ZodTypeAny;
};

export const unknownToolError = (tool: string): string => `Unknown MCP tool "${tool}".`;

export const TOOLS: readonly ToolDefinition[] = [
  {
    name: 'question',
    description: [
      'Ask the human a question in a tab, or request approval with options.',
      'Pass tab as the harness\'s own tab label, read from the JANISSARY_TAB environment variable, so the question opens on that tab.',
      'For kind "choose", options is a list of {label, description?} objects and defaultOption is an exact label; the answer is the chosen label or text typed by the person.',
      'For kind "pick", options is a list of {label, description?} objects, defaultOptions is a list of exact labels, max is a whole number, and the answer is compact JSON array text.',
    ].join(' '),
    inputSchema: questionInputSchema,
  },
];
