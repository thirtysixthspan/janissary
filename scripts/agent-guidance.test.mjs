import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const projectRoot = path.resolve(import.meta.dirname, '..');

function readProjectFile(name) {
  return readFileSync(path.join(projectRoot, name), 'utf8');
}

describe('agent guidance', () => {
  it('keeps Claude Code on the canonical instructions', () => {
    expect(readProjectFile('CLAUDE.md')).toBe('@AGENTS.md\n');
  });

  it('documents the reviewed project map and verification workflow', () => {
    const instructions = readProjectFile('AGENTS.md');

    expect(instructions).toContain('# Repository Guide for Coding Agents');
    expect(instructions).toContain('$janissary/scripts/run.mjs check-diff');
    expect(instructions).toContain('scripts/**/*.test.mjs');
    expect(instructions).toContain('.codex/` and `.claude/');
  });

  it('explains $janissary for finding shipped tasks and scripts', () => {
    const instructions = readProjectFile('AGENTS.md');

    expect(instructions).toContain('## `$janissary`');
    expect(instructions).toContain('$janissary/ai/tasks/<path>');
    expect(instructions).toContain('./scripts/run.mjs <name>');
  });

  it('explains $root and $workspace for locating the project and its clones', () => {
    const instructions = readProjectFile('AGENTS.md');

    expect(instructions).toContain('## `$root` and `$workspace`');
    expect(instructions).toContain('$root/.janissary/workspace');
    expect(instructions).toContain('`$workspace/<name>` is the clone named `<name>`');
  });

  it('directs agents to the Janissary question tool with a fallback', () => {
    const instructions = readProjectFile('AGENTS.md');

    expect(instructions).toContain('## Asking the user questions');
    expect(instructions).toContain('the `question` tool on the `janissary` MCP server');
    expect(instructions).toContain('`JANISSARY_TAB`');
    expect(instructions).toContain("Fall back to your harness's standard way of asking only when");
    expect(instructions).toContain('The Janissary MCP server is not connected');
    expect(instructions).toContain('The `question` tool is not available on that server.');
    expect(instructions).toContain('lacks the functionality the question needs');
  });
});
