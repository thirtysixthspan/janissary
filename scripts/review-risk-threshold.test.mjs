import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// The complex-feature playbook gives each review cycle a run number and removes backlog entries whose
// existing risk is below it, so later rounds work only increasingly risky findings. These assertions
// pin that rule's wording in the one task that carries it.

const repoRoot = path.resolve(import.meta.dirname, '..');
const task = readFileSync(path.join(repoRoot, 'ai/tasks/feature/build-a-complex-feature.md'), 'utf8');

describe('the review risk threshold rule', () => {
  it('counts review runs per cycle and restarts the count', () => {
    expect(task).toContain('Raise the risk bar with each review run');
    expect(task).toContain('one subplan\'s focused review is run 1');
    expect(task).toContain('the first full-PR review is run 1');
    expect(task).toContain('The count restarts at 1 for every cycle');
  });

  it('removes entries below the run number before any repair starts', () => {
    expect(task).toContain('remove every backlog entry whose `Existing Risk` score is below that run\'s number before any repair starts');
    expect(task).toContain('Run 1 therefore removes nothing');
  });

  it('applies the bar in both the subplan cycle and the full-PR cycle', () => {
    expect(task).toContain('counting the focused review as run 1 and each resolution review in items 4 and 5 as the next number');
    expect(task).toContain('counting the first full review as run 1 and each follow-up full review as the next number');
  });

  it('keeps entries at or above the number and entries with an unreadable risk', () => {
    expect(task).toContain('work only the entries at or above it');
    expect(task).toContain('Keep and work an entry whose `Existing Risk` score cannot be read');
  });

  it('leaves the behavioral test cycle out of the rule', () => {
    expect(task).toContain('The behavioral test cycle is not a review run');
  });

  it('reports risk-bar removals in the declined line', () => {
    expect(task).toContain('"below risk <run number>" when the risk bar removed it');
  });
});
