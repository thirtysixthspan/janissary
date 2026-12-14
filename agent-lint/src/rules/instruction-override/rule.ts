import { positionAt } from '../../markdown/position.js';
import type { LintFile, Rule, WholeRunReport } from '../../rule.js';
import { offsetBlocks } from './blocks.js';
import type { OffsetBlock } from './blocks.js';
import { constructionMatches } from './constructions.js';
import type { ConstructionMatch } from './constructions.js';
import { targetCandidates } from './target-candidates.js';
import { createTargetCache, declaresVariation, loadTarget, resolveTargetCandidates } from './targets.js';
import type { ResolvedCandidate, TargetCache } from './targets.js';

function collapsedMatchedText(block: OffsetBlock, match: ConstructionMatch): string {
  return block.fenceText.slice(match.offset, match.endOffset).replaceAll(/\s+/g, ' ').trim();
}

function attributedCandidate(
  resolved: readonly ResolvedCandidate[],
  matchOffset: number,
): ResolvedCandidate | undefined {
  let attributed: ResolvedCandidate | undefined;
  for (const candidate of resolved) {
    if (candidate.offset < matchOffset) {
      attributed = candidate;
    }
  }
  return attributed ?? resolved[0];
}

function reportMatch(
  file: LintFile,
  block: OffsetBlock,
  match: ConstructionMatch,
  resolved: readonly ResolvedCandidate[],
  cache: TargetCache,
  report: WholeRunReport,
): void {
  const attributed = attributedCandidate(resolved, match.offset);
  if (attributed === undefined) {
    return;
  }
  const loaded = loadTarget(cache, attributed.absolutePath);
  if (loaded === undefined) {
    return;
  }
  if (declaresVariation(match, block.fenceText, loaded)) {
    return;
  }
  const { line, column } = positionAt(file.text, block.startOffset + match.offset);
  report(
    file.path,
    line,
    column,
    `Overrides referenced file ${attributed.written}: ${collapsedMatchedText(block, match)}`,
  );
}

function reportBlock(
  file: LintFile,
  block: OffsetBlock,
  cache: TargetCache,
  report: WholeRunReport,
): void {
  const resolved = resolveTargetCandidates(file, targetCandidates(block.fenceText, block.codeText));
  if (resolved.length === 0) {
    return;
  }
  for (const match of constructionMatches(block)) {
    reportMatch(file, block, match, resolved, cache, report);
  }
}

export const instructionOverride: Rule = {
  id: 'instruction-override',
  explanation:
    'An instruction file must not override a referenced instruction file unless the referenced file declares that variation.',
  check: () => {},
  checkAll: (files: LintFile[], report: WholeRunReport) => {
    const cache = createTargetCache(files);
    for (const file of files) {
      for (const block of offsetBlocks(file.text)) {
        reportBlock(file, block, cache, report);
      }
    }
  },
};
