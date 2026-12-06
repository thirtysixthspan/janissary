import type { ToolResult } from '../../mcp/tools.js';
import { refusalText, type Refusal } from './refusals.js';

export function refusalResult(value: Refusal): ToolResult {
  return { text: refusalText(value), isError: true };
}

export function projection(value: Record<string, unknown>): ToolResult {
  return { text: JSON.stringify(value), isError: false, structuredContent: value };
}
