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

    for (const name of ['ai/tasks/hygiene/improve-modularity.md', 'ai/tasks/hygiene/reduce-complexity.md']) {
      const text = readProjectFile(name);
      expect(text).toContain('npm --silent run typecheck:diff:quiet 2>&1');
      expect(text).toContain('npm --silent run test:diff:quiet 2>&1');
      expect(text).toContain('npm run lint:diff 2>&1');
      expect(text).not.toContain('npm --silent run lint:diff:quiet 2>&1');
    }

    expect(readProjectFile('ai/tasks/workspace/fix-build.md')).toContain('npm --silent run check:diff -- --quiet');
    expect(readProjectFile('ai/tasks/workspace/fix-build.md')).toContain('npm --silent run build:quiet');
    const startTask = readProjectFile('ai/tasks/workspace/start-application.md');
    const buildStart = startTask.indexOf('**The build is ');
    const buildParagraph = startTask.slice(buildStart, startTask.indexOf('\n\n', buildStart));

    expect(buildStart).toBeGreaterThan(-1);
    expect(buildParagraph).toContain('npm --silent run build:quiet');
    expect(buildParagraph).toContain('npm run build:web');
    expect(startTask).not.toContain('`npm run build`');
    expect(readProjectFile('ai/tasks/workspace/resolve-conflicts.md')).toContain('npm --silent run check:diff -- --quiet');
  });

  it('forwards --quiet to the hard gate and the rebase in the named playbooks', () => {
    for (const name of [
      'ai/tasks/workspace/fix-build.md',
      'ai/tasks/workspace/open-feature-pull-request.md',
      'ai/tasks/workspace/open-plan-pull-request.md',
      'ai/tasks/feature/build-a-complex-feature.md',
      'ai/tasks/workspace/resolve-conflicts.md',
    ]) {
      expect(readProjectFile(name)).toContain('$janissary/scripts/run.mjs pr-check-gate --quiet');
    }

    expect(readProjectFile('ai/tasks/workspace/merge-change-to-master.md')).toContain('$janissary/scripts/run.mjs pr-rebase origin my-branch-name --check-diff --quiet');
    expect(readProjectFile('ai/tasks/workspace/resolve-conflicts.md')).toContain('$janissary/scripts/run.mjs pr-rebase origin <branch> --quiet');
  });

  it('tells agents to search the retained log when a check fails', () => {
    for (const name of [
      'ai/tasks/workspace/open-feature-pull-request.md',
      'ai/tasks/workspace/open-plan-pull-request.md',
      'ai/tasks/workspace/resolve-conflicts.md',
      'ai/tasks/feature/build-a-complex-feature.md',
      'ai/tasks/hygiene/improve-modularity.md',
      'ai/tasks/hygiene/reduce-complexity.md',
    ]) {
      const text = readProjectFile(name);
      expect(text).toContain('rg -n');
      expect(text).toContain('read the original log');
      expect(text).toContain('instead of quoting a tool excerpt');
    }
  });

  it('keeps diagnostic-consuming commands detailed in the hygiene playbooks', () => {
    for (const name of ['ai/tasks/hygiene/improve-modularity.md', 'ai/tasks/hygiene/reduce-complexity.md']) {
      const text = readProjectFile(name);
      expect(text).toContain('npm run typecheck 2>&1');
      expect(text).toContain('npm run lint 2>&1');
      expect(text).toContain('npm run test 2>&1');
      expect(text).toContain('npm run quality 2>&1');
    }
    expect(readProjectFile('ai/tasks/hygiene/reduce-complexity.md')).toContain('sonarjs/cognitive-complexity');
    expect(readProjectFile('ai/tasks/hygiene/improve-modularity.md')).toContain('✖ 16 problems (0 errors, 16 warnings)');
  });

  it('keeps the hygiene verification lint output countable', () => {
    for (const name of ['ai/tasks/hygiene/improve-modularity.md', 'ai/tasks/hygiene/reduce-complexity.md']) {
      const text = readProjectFile(name);
      const verificationStart = text.indexOf('## Step 6 — Verify');
      const verification = text.slice(verificationStart, text.indexOf('\n## ', verificationStart + 1));

      expect(verificationStart).toBeGreaterThan(-1);
      expect(verification).toContain('npm run lint:diff 2>&1');
      expect(verification).not.toContain('lint:diff:quiet');
      expect(verification).toContain('npm --silent run typecheck:diff:quiet 2>&1');
      expect(verification).toContain('npm --silent run test:diff:quiet 2>&1');
      expect(verification).toContain('after-numbers come from Step 6');
      expect(verification).toContain('✖ … problems (… errors, … warnings)');
      expect(text).toContain('Fill the after-values in');
    }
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

  it('names the quiet diff runner in the remaining agent playbooks', () => {
    for (const name of [
      'ai/tasks/feature/build-a-feature.md',
      'ai/tasks/feature/build-a-complex-feature.md',
      'ai/tasks/feature/work-pull-request-issue.md',
      'ai/tasks/work-an-issue.md',
      'ai/tasks/fix-a-bug.md',
      'ai/tasks/resolve-technical-debt.md',
      'ai/tasks/feature/remove-an-existing-feature.md',
      'ai/tasks/update-documentation.md',
    ]) {
      const text = readProjectFile(name);
      expect(text).toContain('npm --silent run check:diff -- --quiet');
      expect(text).not.toContain('$janissary/scripts/run.mjs check-diff');
    }
  });

  it('names the quiet diff, build, and gate in the build-repair and conflict playbooks', () => {
    const fixBuild = readProjectFile('ai/tasks/workspace/fix-build.md');
    const resolveConflicts = readProjectFile('ai/tasks/workspace/resolve-conflicts.md');

    expect(fixBuild).toContain('Run `npm --silent run check:diff -- --quiet` after each repair, `npm --silent run build:quiet`, and `$janissary/scripts/run.mjs pr-check-gate --quiet` before publishing.');
    expect(fixBuild).toContain('Also run the production build and `$janissary/scripts/run.mjs pr-check-gate --quiet` as appropriate');
    expect(fixBuild).toContain('Prove `npm --silent run build:quiet` locally');
    expect(fixBuild).toContain('<focused commands, npm --silent run build:quiet, and pr-check-gate outcomes>');
    expect(fixBuild).not.toContain('`npm run build`');

    expect(resolveConflicts).toContain('Run `npm --silent run check:diff -- --quiet` while iterating and `$janissary/scripts/run.mjs pr-check-gate --quiet` as the build gate.');
    expect(resolveConflicts).toContain('Use `npm --silent run check:diff -- --quiet` while iterating and `$janissary/scripts/run.mjs pr-check-gate --quiet` to prove the build.');
    expect(resolveConflicts).toContain('re-run `$janissary/scripts/run.mjs pr-check-gate --quiet`, and retry the push.');
  });

  it('names the quiet typecheck alias in the hygiene Step 6 TypeScript checks', () => {
    for (const name of ['ai/tasks/hygiene/improve-modularity.md', 'ai/tasks/hygiene/reduce-complexity.md']) {
      const text = readProjectFile(name);
      const verificationStart = text.indexOf('## Step 6 — Verify');
      const verification = text.slice(verificationStart, text.indexOf('\n## ', verificationStart + 1));

      expect(verification).toContain('**TypeScript is clean.** `npm --silent run typecheck:diff:quiet` must have no errors.');
      expect(verification).not.toContain('`npm run typecheck:diff` must have no errors');
    }
  });
});
