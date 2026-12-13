import { createHash } from 'node:crypto';
import { talismanOverlap } from '../../talisman-overlap.js';

export interface BlockOccurrence {
  path: string;
  fileOrder: number;
  line: number;
  column: number;
  words: string[];
  text: string;
}

export interface BlockClusterVariant {
  occurrences: BlockOccurrence[];
  similarity: number;
}

export interface PossiblyRelatedBlock {
  representativeOccurrence: BlockOccurrence;
  similarity: number;
}

export interface BlockCluster {
  representativeOccurrence: BlockOccurrence;
  variants: BlockClusterVariant[];
  possiblyRelated: PossiblyRelatedBlock[];
}

export const DEFAULT_MINIMUM_WORDS = 50;
export const DEFAULT_MINIMUM_SHARED_TRIGRAMS = 10;
export const DEFAULT_MERGE_THRESHOLD = 0.55;
export const DEFAULT_RELATED_THRESHOLD = 0.35;
export const DEFAULT_MINIMUM_FILES = 3;

export interface ClusterBlocksOptions {
  minimumWords?: number;
  minimumSharedTrigrams?: number;
  mergeThreshold?: number;
  relatedThreshold?: number;
  minimumFiles?: number;
}

interface Variant {
  occurrences: BlockOccurrence[];
  firstIndex: number;
  trigramSequence: string[];
  trigramSet: Set<string>;
}

interface ClusterVariant {
  variant: Variant;
  similarity: number;
}

interface ClusterState {
  representative: Variant;
  variants: ClusterVariant[];
  possiblyRelated: PossiblyRelatedBlock[];
}

interface PairScore {
  similarity: number;
  sharedTrigrams: number;
}

function trigramSequence(words: string[]): string[] {
  const sequence: string[] = [];
  for (let index = 0; index + 2 < words.length; index += 1) {
    sequence.push(`${words[index]} ${words[index + 1]} ${words[index + 2]}`);
  }
  return sequence;
}

function sharedTrigramCount(first: Set<string>, second: Set<string>): number {
  const [smaller, larger] = first.size <= second.size ? [first, second] : [second, first];
  let count = 0;
  for (const trigram of smaller) {
    if (larger.has(trigram)) {
      count += 1;
    }
  }
  return count;
}

function scorePair(first: Variant, second: Variant): PairScore {
  return {
    similarity: talismanOverlap(first.trigramSequence, second.trigramSequence),
    sharedTrigrams: sharedTrigramCount(first.trigramSet, second.trigramSet),
  };
}

function compareVariants(first: Variant, second: Variant): number {
  if (first.occurrences.length !== second.occurrences.length) {
    return second.occurrences.length - first.occurrences.length;
  }
  return first.firstIndex - second.firstIndex;
}

function groupVariants(input: BlockOccurrence[], minimumWords: number): Variant[] {
  const byHash = new Map<string, Variant>();
  for (let index = 0; index < input.length; index += 1) {
    const occurrence = input[index];
    if (occurrence === undefined || occurrence.words.length < minimumWords) {
      continue;
    }
    const hash = createHash('sha256').update(occurrence.words.join(' ')).digest('hex');
    const existing = byHash.get(hash);
    if (existing !== undefined) {
      existing.occurrences.push(occurrence);
      continue;
    }
    const sequence = trigramSequence(occurrence.words);
    byHash.set(hash, {
      occurrences: [occurrence],
      firstIndex: index,
      trigramSequence: sequence,
      trigramSet: new Set(sequence),
    });
  }
  return [...byHash.values()].sort(compareVariants);
}

function isReportable(cluster: ClusterState, minimumFiles: number): boolean {
  const paths = new Set<string>();
  for (const { variant } of cluster.variants) {
    for (const occurrence of variant.occurrences) {
      paths.add(occurrence.path);
    }
  }
  return paths.size >= minimumFiles;
}

function toBlockCluster(cluster: ClusterState): BlockCluster {
  const variants = [...cluster.variants]
    .sort((first, second) => compareVariants(first.variant, second.variant))
    .map(({ variant, similarity }) => ({ occurrences: variant.occurrences, similarity }));
  return {
    representativeOccurrence: cluster.representative.occurrences[0],
    variants,
    possiblyRelated: cluster.possiblyRelated,
  };
}

interface Placement {
  bestCluster: ClusterState | undefined;
  bestSimilarity: number;
  firstBandCluster: ClusterState | undefined;
  firstBandSimilarity: number;
}

function findPlacement(variant: Variant, clusters: ClusterState[], minimumSharedTrigrams: number, mergeThreshold: number, relatedThreshold: number): Placement {
  const placement: Placement = {
    bestCluster: undefined,
    bestSimilarity: 0,
    firstBandCluster: undefined,
    firstBandSimilarity: 0,
  };
  for (const cluster of clusters) {
    const score = scorePair(variant, cluster.representative);
    if (score.sharedTrigrams < minimumSharedTrigrams) {
      continue;
    }
    if (score.similarity >= mergeThreshold) {
      if (placement.bestCluster === undefined || score.similarity > placement.bestSimilarity) {
        placement.bestCluster = cluster;
        placement.bestSimilarity = score.similarity;
      }
    } else if (score.similarity >= relatedThreshold && placement.firstBandCluster === undefined) {
      placement.firstBandCluster = cluster;
      placement.firstBandSimilarity = score.similarity;
    }
  }
  return placement;
}

export function clusterBlocks(input: BlockOccurrence[], options?: ClusterBlocksOptions): BlockCluster[] {
  const minimumWords = options?.minimumWords ?? DEFAULT_MINIMUM_WORDS;
  const minimumSharedTrigrams = options?.minimumSharedTrigrams ?? DEFAULT_MINIMUM_SHARED_TRIGRAMS;
  const mergeThreshold = options?.mergeThreshold ?? DEFAULT_MERGE_THRESHOLD;
  const relatedThreshold = options?.relatedThreshold ?? DEFAULT_RELATED_THRESHOLD;
  const minimumFiles = options?.minimumFiles ?? DEFAULT_MINIMUM_FILES;
  const clusters: ClusterState[] = [];
  for (const variant of groupVariants(input, minimumWords)) {
    const placement = findPlacement(variant, clusters, minimumSharedTrigrams, mergeThreshold, relatedThreshold);
    if (placement.firstBandCluster !== undefined) {
      placement.firstBandCluster.possiblyRelated.push({
        representativeOccurrence: variant.occurrences[0],
        similarity: placement.firstBandSimilarity,
      });
    }
    if (placement.bestCluster !== undefined) {
      placement.bestCluster.variants.push({ variant, similarity: placement.bestSimilarity });
    } else {
      clusters.push({
        representative: variant,
        variants: [{ variant, similarity: 1 }],
        possiblyRelated: [],
      });
    }
  }
  return clusters.filter((cluster) => isReportable(cluster, minimumFiles)).map(toBlockCluster);
}
