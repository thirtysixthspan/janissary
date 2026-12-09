import { describe, it, expect } from 'vitest';
import {
  OPENCODE_EFFORT_NEEDS_MODEL, opencodeConfigAssignment, opencodeEffortRefusal, opencodeModelRef,
} from './opencode-config.js';

function exported(assignment: string | undefined): Record<string, unknown> {
  const prefix = "OPENCODE_CONFIG_CONTENT='";
  expect(assignment?.startsWith(prefix)).toBe(true);
  expect(assignment?.endsWith("'")).toBe(true);
  return JSON.parse(assignment?.slice(prefix.length, -1) ?? '') as Record<string, unknown>;
}

describe('opencodeModelRef', () => {
  it('names a bare model when no variant is given', () => {
    expect(opencodeModelRef('google/gemini-3')).toBe('google/gemini-3');
  });

  it('appends the variant after a #', () => {
    expect(opencodeModelRef('google/gemini-3', 'high')).toBe('google/gemini-3#high');
  });

  it('has no reference for a variant without a model', () => {
    expect(opencodeModelRef(undefined, 'high')).toBeUndefined();
  });
});

describe('opencodeConfigAssignment', () => {
  it('exports the model alone', () => {
    expect(exported(opencodeConfigAssignment({ model: 'opencode-go/deepseek-v4-pro' })))
      .toEqual({ model: 'opencode-go/deepseek-v4-pro' });
  });

  it('exports the model with its variant', () => {
    expect(exported(opencodeConfigAssignment({ model: 'opencode-go/deepseek-v4-pro', variant: 'max' })))
      .toEqual({ model: 'opencode-go/deepseek-v4-pro#max' });
  });

  it('holds the model and the MCP block in one object', () => {
    const mcp = { servers: { janissary: { type: 'remote' } } };
    expect(exported(opencodeConfigAssignment({ model: 'a/b', variant: 'low', mcp }))).toEqual({ model: 'a/b#low', mcp });
  });

  it('exports nothing when there is nothing to configure', () => {
    expect(opencodeConfigAssignment({})).toBeUndefined();
    expect(opencodeConfigAssignment({ variant: 'high' })).toBeUndefined();
  });

  it('shell-quotes a value containing a single quote', () => {
    expect(opencodeConfigAssignment({ model: "a/b'c" })).toBe(String.raw`OPENCODE_CONFIG_CONTENT='{"model":"a/b'\''c"}'`);
  });
});

describe('opencodeEffortRefusal', () => {
  it('refuses an opencode effort with no model', () => {
    expect(opencodeEffortRefusal('opencode', undefined, 'high')).toBe(OPENCODE_EFFORT_NEEDS_MODEL);
  });

  it('accepts an opencode effort with a model, and no effort at all', () => {
    expect(opencodeEffortRefusal('opencode', 'a/b', 'high')).toBeUndefined();
    expect(opencodeEffortRefusal('opencode', undefined, undefined)).toBeUndefined();
  });

  it.each(['claude', 'codex'])('leaves %s effort alone without a model', (name) => {
    expect(opencodeEffortRefusal(name, undefined, 'high')).toBeUndefined();
  });
});
