import { segmentBlocks } from '../../markdown/segment-blocks.js';
import type { SegmentedBlock } from '../../markdown/segment-blocks.js';
import type { LintFile, Rule, WholeRunReport } from '../../rule.js';
import { clusterBlocks } from './duplicate-block-clustering.js';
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

function collectOccurrences(files: LintFile[]): BlockOccurrence[] {
  const occurrences: BlockOccurrence[] = [];
  files.forEach((file, fileOrder) => {
    for (const block of segmentBlocks(file.text)) {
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

export const duplicateBlockAcrossFiles: Rule = {
  id: 'duplicate-block-across-files',
  explanation: 'Guidance duplicated across files should be extracted into shared guidance.',
  check: () => {},
  checkAll: (files: LintFile[], report: WholeRunReport) => {
    const clusters = [...clusterBlocks(collectOccurrences(files))].sort(compareClusters);
    for (const cluster of clusters) {
      const representative = cluster.representativeOccurrence;
      report(representative.path, representative.line, representative.column, formatMessage(cluster));
    }
  },
};
