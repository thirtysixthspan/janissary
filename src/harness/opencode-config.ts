import { shellQuote } from '../shell/quote.js';

// OpenCode reads its model, and the model's variant (its name for an effort level), from
// configuration rather than the command line: the `model` key takes `provider/model` with an
// optional `#variant` suffix. A variant alone names no model, so it has no reference.
export function opencodeModelRef(model: string | undefined, variant?: string): string | undefined {
  if (!model) return undefined;
  return variant ? `${model}#${variant}` : model;
}

type OpencodeConfigParts = { model?: string; variant?: string; mcp?: Record<string, unknown> };

// The inline config layer an opencode launch exports through `OPENCODE_CONFIG_CONTENT`, holding the
// model reference and the MCP block together, so one assignment carries both. Undefined when there
// is nothing to configure.
export function opencodeConfigAssignment({ model, variant, mcp }: OpencodeConfigParts): string | undefined {
  const ref = opencodeModelRef(model, variant);
  const config = { ...(ref !== undefined && { model: ref }), ...(mcp !== undefined && { mcp }) };
  if (Object.keys(config).length === 0) return undefined;
  return `OPENCODE_CONFIG_CONTENT=${shellQuote(JSON.stringify(config))}`;
}

export const OPENCODE_EFFORT_NEEDS_MODEL = 'OpenCode effort is a model variant and requires --model.';

// An opencode effort is only expressible as a variant of a named model.
export function opencodeEffortRefusal(name: string, model: string | undefined, effort: string | undefined): string | undefined {
  return name === 'opencode' && effort && !model ? OPENCODE_EFFORT_NEEDS_MODEL : undefined;
}
