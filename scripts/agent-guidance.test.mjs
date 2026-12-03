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

  it('switches routine agent checks to the exact quiet spellings', () => {
    const instructions = readProjectFile('AGENTS.md');
    const workflowStart = instructions.indexOf('**Always use the fast diff-scoped commands**');
    const fenceStart = instructions.indexOf('```', workflowStart);
    const workflow = instructions.slice(fenceStart + 3, instructions.indexOf('```', fenceStart + 3));

    expect(workflow).toContain('npm --silent run lint:diff:quiet');
    expect(workflow).toContain('npm --silent run typecheck:diff:quiet');
    expect(workflow).toContain('npm --silent run test:diff:server:quiet');
    expect(workflow).toContain('npm --silent run test:diff:web:quiet');
    expect(workflow).toContain('npm --silent run check:diff -- --quiet');
    expect(workflow).not.toContain('$janissary/scripts/run.mjs lint-files');
    expect(workflow).not.toContain('npm run typecheck:diff');
    expect(workflow).not.toContain('npm run test:diff:');
    expect(workflow).not.toContain('$janissary/scripts/run.mjs check-diff');
  });

  it('keeps the detailed runner command and the full CI commands intact', () => {
    const instructions = readProjectFile('AGENTS.md');
    const runningScripts = instructions.slice(instructions.indexOf('## Running scripts'));
    expect(runningScripts).toContain('$janissary/scripts/run.mjs check-diff');

    const ci = readProjectFile('.github/workflows/ci.yml');
    for (const command of ['npm run typecheck', 'npm run lint', 'npm run test', 'npm run build']) {
      expect(ci).toContain(`- run: ${command}`);
    }
    expect(ci).not.toContain(':quiet');
  });

  it('names the quiet diff runner in AGENTS.md workflow prose and summary', () => {
    const instructions = readProjectFile('AGENTS.md');

    expect(instructions).toContain('or just run **`npm --silent run check:diff -- --quiet`** which automatically:');
    expect(instructions).toContain('| `npm --silent run check:diff -- --quiet` | After each change | AI (always) | ~10-40s |');
  });
});
