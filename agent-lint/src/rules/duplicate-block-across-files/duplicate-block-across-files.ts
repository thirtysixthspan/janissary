import { segmentBlocks } from '../../markdown/segment-blocks.js';
import type { SegmentedBlock } from '../../markdown/segment-blocks.js';
import type { LintFile, Rule, RuleOptions, WholeRunReport } from '../../rule.js';
import {
  clusterBlocks,
  DEFAULT_MERGE_THRESHOLD,
  DEFAULT_MINIMUM_WORDS,
  DEFAULT_RELATED_THRESHOLD,
} from './duplicate-block-clustering.js';
import type {
  BlockCluster,
  BlockClusterVariant,
  BlockOccurrence,
  PossiblyRelatedBlock,
} from './duplicate-block-clustering.js';

const EXTRACTION_INSTRUCTION =
  'Extract the common guidance to a shared guidance file, replace each occurrence with a reference a standalone task execution will follow (the existing "execute X in full" pattern), and preserve sentences unique to each variant rather than blind-replacing.';

function toBlockOccurrence(block: SegmentedBlock, path: string, fileOrder: number): BlockOccurrence {
  return {
    path,
    fileOrder,
    line: block.firstLine,
    column: block.firstNonBlankColumn,
    words: block.words,
    text: block.text,
  };
}

function collectOccurrences(files: LintFile[], minimumWords: number): BlockOccurrence[] {
  const occurrences: BlockOccurrence[] = [];
  files.forEach((file, fileOrder) => {
    for (const block of segmentBlocks(file.text, minimumWords)) {
      occurrences.push(toBlockOccurrence(block, file.path, fileOrder));
    }
  });
  return occurrences;
}

function compareClusters(first: BlockCluster, second: BlockCluster): number {
  const firstRepresentative = first.representativeOccurrence;
  const secondRepresentative = second.representativeOccurrence;
  if (firstRepresentative.fileOrder !== secondRepresentative.fileOrder) {
    return firstRepresentative.fileOrder - secondRepresentative.fileOrder;
  }
  if (firstRepresentative.line !== secondRepresentative.line) {
    return firstRepresentative.line - secondRepresentative.line;
  }
  return firstRepresentative.column - secondRepresentative.column;
}

function formatEntry(occurrence: BlockOccurrence, similarity: number): string {
  return `${occurrence.path}:${occurrence.line} (similarity ${similarity.toFixed(2)})`;
}

function variantEntries(variant: BlockClusterVariant): string[] {
  return variant.occurrences.map((occurrence) => formatEntry(occurrence, variant.similarity));
}

function relatedEntry(related: PossiblyRelatedBlock): string {
  return formatEntry(related.representativeOccurrence, related.similarity);
}

function collapsedText(text: string): string {
  return text.replaceAll(/\s+/g, ' ').trim();
}

function formatMessage(cluster: BlockCluster): string {
  const representative = cluster.representativeOccurrence;
  const occurrences = cluster.variants.flatMap((variant) => variant.occurrences);
  const fileCount = new Set(occurrences.map((occurrence) => occurrence.path)).size;
  const occurrenceEntries = cluster.variants.flatMap(variantEntries);
  const relatedEntries = cluster.possiblyRelated.map(relatedEntry);
  const relatedSentence =
    relatedEntries.length === 0 ? '' : ` Possibly related: ${relatedEntries.join(', ')}.`;
  return (
    `Near-duplicate guidance block in ${fileCount} files (${occurrences.length} occurrences). ` +
    `Representative at ${representative.path}:${representative.line}: "${collapsedText(representative.text)}". ` +
    `Occurrences: ${occurrenceEntries.join(', ')}.${relatedSentence} ${EXTRACTION_INSTRUCTION}`
  );
}

function isIntegerAtLeast(value: unknown, minimum: number): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= minimum;
}

function isThreshold(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

function numericOption(options: RuleOptions | undefined, key: string): number | undefined {
  const value = options?.[key];
  return typeof value === 'number' ? value : undefined;
}

function validateDuplicateBlockOptions(options: RuleOptions): string | undefined {
  const accepted = ['minimum_files', 'minimum_words', 'minimum_shared_trigrams', 'merge_threshold', 'related_threshold'];
  for (const key of Object.keys(options)) {
    if (!accepted.includes(key)) {
      return `unknown option "${key}"`;
    }
  }
  if (options['minimum_files'] !== undefined && !isIntegerAtLeast(options['minimum_files'], 2)) {
    return 'minimum_files must be an integer of at least 2';
  }
  if (options['minimum_words'] !== undefined && !isIntegerAtLeast(options['minimum_words'], 3)) {
    return 'minimum_words must be an integer of at least 3';
  }
  if (options['minimum_shared_trigrams'] !== undefined && !isIntegerAtLeast(options['minimum_shared_trigrams'], 1)) {
    return 'minimum_shared_trigrams must be an integer of at least 1';
  }
  if (options['merge_threshold'] !== undefined && !isThreshold(options['merge_threshold'])) {
    return 'merge_threshold must be a number between 0 and 1';
  }
  if (options['related_threshold'] !== undefined && !isThreshold(options['related_threshold'])) {
    return 'related_threshold must be a number between 0 and 1';
  }
  const mergeThreshold = numericOption(options, 'merge_threshold') ?? DEFAULT_MERGE_THRESHOLD;
  const relatedThreshold = numericOption(options, 'related_threshold') ?? DEFAULT_RELATED_THRESHOLD;
  if (relatedThreshold > mergeThreshold) {
    return 'related_threshold must not exceed merge_threshold';
  }
  return undefined;
}

export const duplicateBlockAcrossFiles: Rule = {
  id: 'duplicate-block-across-files',
  explanation: 'Guidance duplicated across files should be extracted into shared guidance.',
  check: () => {},
  validateOptions: validateDuplicateBlockOptions,
  checkAll: (files: LintFile[], report: WholeRunReport, options?: RuleOptions) => {
    const minimumWords = numericOption(options, 'minimum_words') ?? DEFAULT_MINIMUM_WORDS;
    const clusters = [
      ...clusterBlocks(collectOccurrences(files, minimumWords), {
        minimumWords,
        minimumSharedTrigrams: numericOption(options, 'minimum_shared_trigrams'),
        mergeThreshold: numericOption(options, 'merge_threshold'),
        relatedThreshold: numericOption(options, 'related_threshold'),
        minimumFiles: numericOption(options, 'minimum_files'),
      }),
    ].sort(compareClusters);
    for (const cluster of clusters) {
      const representative = cluster.representativeOccurrence;
      report(representative.path, representative.line, representative.column, formatMessage(cluster));
    }
  },
};
