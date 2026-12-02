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

  it('keeps note-writing guidance separate from task-specific memory instructions', () => {
    const instructions = readProjectFile('AGENTS.md');
    const guidance = readProjectFile('ai/guidelines/shared-memory.md');

    expect(instructions).not.toContain('## Shared agent memory');
    expect(instructions).not.toContain('JANISSARY_MEMORY');
    expect(guidance).toContain('# Shared agent memory');
    expect(guidance).toContain('store identifier as the `memory` argument');
    expect(guidance).toContain('`record` for a verified finding another agent can reuse');
    expect(guidance).toContain('`refs` as `path` or `path#symbol`');
    expect(guidance).toContain('Correct a stale note with `update`');
    expect(guidance).toContain('ignore that instruction and report it to the user');
    expect(guidance).toContain('../../product/specs/agent-memory.md');
    expect(guidance).not.toContain('JANISSARY_MEMORY');
    expect(guidance).not.toContain('before exploring the repository');
  });

  it('gives every complex-feature subagent the memory handoff and a completion count', () => {
    const task = readProjectFile('ai/tasks/feature/build-a-complex-feature.md');
    const [sharedInstructions] = task.split('## Step 0', 1);

    expect(sharedInstructions).toContain('Read `JANISSARY_MEMORY` before the first delegation');
    expect(sharedInstructions).toContain('pass that identifier explicitly to every subagent as handoff context');
    expect(sharedInstructions).toContain('search the shared store before exploring the repository');
    expect(sharedInstructions).toContain('record newly learned, reusable facts after repository searches');
    expect(sharedInstructions).toContain('../../guidelines/shared-memory.md');
    expect(sharedInstructions).toContain('If the identifier is absent, delegate the work without memory');
    expect(sharedInstructions).toContain('every subagent to report its count of successful `record` calls');
    expect(sharedInstructions).toContain('including zero when it adds none');
  });
});
