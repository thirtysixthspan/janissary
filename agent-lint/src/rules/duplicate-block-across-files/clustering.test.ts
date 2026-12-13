import { describe, expect, it } from 'vitest';
import { talismanOverlap } from '../../talisman-overlap.js';
import { clusterBlocks } from './clustering.js';
import type { BlockCluster, BlockOccurrence } from './clustering.js';

function seg(prefix: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => `${prefix}${index}`);
}

function concat(...parts: string[][]): string[] {
  return parts.flat();
}

function occ(
  words: string[],
  path: string,
  fileOrder: number,
  line = 10,
  column = 1,
  text = words.join(' '),
): BlockOccurrence {
  return { path, fileOrder, line, column, words, text };
}

function occs(words: string[], places: ReadonlyArray<readonly [string, number]>): BlockOccurrence[] {
  return places.map(([path, fileOrder], index) => occ(words, path, fileOrder, (index + 1) * 10));
}

function clusterWithMinimumFiles(input: BlockOccurrence[], minimumFiles: number): BlockCluster[] {
  return clusterBlocks(input, { minimumFiles, minimumWords: 30 });
}

function overlapOf(first: string[], second: string[]): number {
  const trigrams = (words: string[]): string[] =>
    words.slice(0, -2).map((_, index) => words.slice(index, index + 3).join(' '));
  return talismanOverlap(trigrams(first), trigrams(second));
}

describe('clusterBlocks', () => {
  it('forms one cluster for an exact block in two files', () => {
    const words = seg('w', 32);
    const first = occ(words, 'one.md', 0, 3, 5, 'First text');
    const second = occ(words, 'two.md', 1, 7, 2, 'Second text');
    const clusters = clusterWithMinimumFiles([first, second], 2);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.representativeOccurrence).toEqual(first);
    expect(clusters[0]?.variants).toHaveLength(1);
    expect(clusters[0]?.variants[0]?.occurrences).toEqual([first, second]);
    expect(clusters[0]?.variants[0]?.similarity).toBe(1);
    expect(clusters[0]?.possiblyRelated).toEqual([]);
  });

  it('merges canonical, medium, and short variants into the canonical creator cluster', () => {
    const shared = seg('sall', 36);
    const canonical = concat(shared, seg('ucan', 24));
    const medium = concat(shared, seg('umed', 12));
    const short = concat(shared, seg('ushort', 2));
    const canonicalOccs = occs(canonical, [
      ['c1.md', 0],
      ['c2.md', 1],
      ['c3.md', 2],
    ]);
    const mediumOccs = occs(medium, [
      ['m1.md', 3],
      ['m2.md', 4],
    ]);
    const shortOccs = occs(short, [['s1.md', 5]]);
    const clusters = clusterBlocks([...canonicalOccs, ...mediumOccs, ...shortOccs], { minimumWords: 30 });
    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.representativeOccurrence).toEqual(canonicalOccs[0]);
    expect(clusters[0]?.variants.map((variant) => variant.occurrences)).toEqual([
      canonicalOccs,
      mediumOccs,
      shortOccs,
    ]);
    expect(clusters[0]?.variants[1]?.similarity).toBeCloseTo(34 / 46);
    expect(clusters[0]?.variants[2]?.similarity).toBeCloseTo(34 / 36);
  });

  it('merges a pair scoring exactly 0.55 with at least 10 shared trigrams', () => {
    const shared = seg('sh', 24);
    const first = concat(shared, seg('fa', 18));
    const second = concat(shared, seg('fb', 18));
    const firstOccs = occs(first, [
      ['a1.md', 0],
      ['a2.md', 1],
    ]);
    const secondOccs = occs(second, [['b1.md', 2]]);
    const clusters = clusterBlocks([...firstOccs, ...secondOccs], { minimumWords: 30 });
    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.variants).toHaveLength(2);
    expect(clusters[0]?.variants[1]?.occurrences).toEqual(secondOccs);
    expect(clusters[0]?.variants[1]?.similarity).toBeCloseTo(0.55);
  });

  it('lists a pair scoring exactly 0.35 as possibly related rather than merged', () => {
    const shared = seg('sh', 16);
    const first = concat(shared, seg('fa', 26));
    const second = concat(shared, seg('fb', 26));
    const firstOccs = occs(first, [
      ['a1.md', 0],
      ['a2.md', 1],
    ]);
    const secondOccs = occs(second, [
      ['b1.md', 2],
      ['b2.md', 3],
    ]);
    const clusters = clusterWithMinimumFiles([...firstOccs, ...secondOccs], 2);
    expect(clusters).toHaveLength(2);
    expect(clusters[0]?.variants).toHaveLength(1);
    expect(clusters[0]?.possiblyRelated).toHaveLength(1);
    expect(clusters[0]?.possiblyRelated[0]?.representativeOccurrence).toEqual(secondOccs[0]);
    expect(clusters[0]?.possiblyRelated[0]?.similarity).toBeCloseTo(0.35);
    expect(clusters[1]?.representativeOccurrence).toEqual(secondOccs[0]);
    expect(clusters[1]?.possiblyRelated).toEqual([]);
  });

  it('joins the later qualifying cluster while staying possibly related to the first band cluster', () => {
    const segA = seg('sa', 18);
    const segB = seg('sb', 26);
    const first = concat(segA, seg('ua', 24));
    const second = concat(segB, seg('ub', 16));
    const candidate = concat(segA, segB);
    const firstOccs = occs(first, [
      ['a1.md', 0],
      ['a2.md', 1],
      ['a3.md', 2],
    ]);
    const secondOccs = occs(second, [
      ['b1.md', 3],
      ['b2.md', 4],
    ]);
    const candidateOccs = occs(candidate, [['c1.md', 5]]);
    const clusters = clusterBlocks([...firstOccs, ...secondOccs, ...candidateOccs], { minimumWords: 30 });
    expect(clusters).toHaveLength(2);
    expect(clusters[0]?.variants).toHaveLength(1);
    expect(clusters[0]?.possiblyRelated).toHaveLength(1);
    expect(clusters[0]?.possiblyRelated[0]?.representativeOccurrence).toEqual(candidateOccs[0]);
    expect(clusters[0]?.possiblyRelated[0]?.similarity).toBeCloseTo(0.4);
    expect(clusters[1]?.variants.map((variant) => variant.occurrences)).toEqual([
      secondOccs,
      candidateOccs,
    ]);
    expect(clusters[1]?.variants[1]?.similarity).toBeCloseTo(0.6);
    expect(clusters[1]?.possiblyRelated).toEqual([]);
  });

  it('records a band representative as possibly related only to the first-created band cluster', () => {
    const segA = seg('sa', 18);
    const segB = seg('sb', 18);
    const first = concat(segA, seg('ua', 24));
    const second = concat(segB, seg('ub', 24));
    const candidate = concat(segA, segB, seg('uc', 6));
    const clusters = clusterWithMinimumFiles(
      [
        ...occs(first, [
          ['a1.md', 0],
          ['a2.md', 1],
          ['a3.md', 2],
        ]),
        ...occs(second, [
          ['b1.md', 3],
          ['b2.md', 4],
        ]),
        ...occs(candidate, [
          ['c1.md', 5],
          ['c2.md', 6],
        ]),
      ],
      2,
    );
    expect(clusters).toHaveLength(3);
    expect(clusters[0]?.possiblyRelated).toHaveLength(1);
    expect(clusters[0]?.possiblyRelated[0]?.similarity).toBeCloseTo(0.4);
    expect(clusters[1]?.possiblyRelated).toEqual([]);
    expect(clusters[2]?.possiblyRelated).toEqual([]);
    expect(clusters[2]?.variants).toHaveLength(1);
  });

  it('neither merges nor lists a pair whose ratio is high but shared trigrams are fewer than 10', () => {
    const pattern = seg('p', 9);
    const cyclic = (offset: number): string[] =>
      Array.from({ length: 32 }, (_, index) => pattern[(index + offset) % 9] ?? '');
    const clusters = clusterWithMinimumFiles(
      [
        ...occs(cyclic(0), [
          ['a1.md', 0],
          ['a2.md', 1],
        ]),
        ...occs(cyclic(1), [
          ['b1.md', 2],
          ['b2.md', 3],
        ]),
      ],
      2,
    );
    expect(clusters).toHaveLength(2);
    expect(clusters.every((cluster) => cluster.possiblyRelated.length === 0)).toBe(true);
    expect(clusters.every((cluster) => cluster.variants.length === 1)).toBe(true);
  });

  it('neither merges nor lists a band pair sharing fewer than 10 distinct trigrams', () => {
    const pattern = seg('p', 9);
    const bandWords = (prefix: string): string[] => {
      const cycle = Array.from({ length: 11 }, (_, index) => pattern[index % 9] ?? '');
      const filler = seg(prefix, 13);
      const last = filler[filler.length - 1] ?? '';
      return concat(cycle, filler, Array.from({ length: 6 }, () => last));
    };
    const clusters = clusterWithMinimumFiles(
      [
        ...occs(bandWords('fa'), [
          ['a1.md', 0],
          ['a2.md', 1],
        ]),
        ...occs(bandWords('fb'), [
          ['b1.md', 2],
          ['b2.md', 3],
        ]),
      ],
      2,
    );
    expect(clusters).toHaveLength(2);
    expect(clusters.every((cluster) => cluster.possiblyRelated.length === 0)).toBe(true);
  });

  it('does not join transitively through a non-representative variant', () => {
    const segCommon = seg('sc', 26);
    const segMiddle = seg('sm', 34);
    const segTail = seg('st', 18);
    const canonical = concat(segCommon, segTail);
    const middle = concat(segCommon, segMiddle);
    const transitive = concat(segMiddle, segTail);
    expect(overlapOf(transitive, middle)).toBeGreaterThanOrEqual(0.55);
    expect(overlapOf(transitive, canonical)).toBeCloseTo(16 / 42);
    const canonicalOccs = occs(canonical, [
      ['c1.md', 0],
      ['c2.md', 1],
      ['c3.md', 2],
    ]);
    const middleOccs = occs(middle, [
      ['m1.md', 3],
      ['m2.md', 4],
    ]);
    const transitiveOccs = occs(transitive, [
      ['t1.md', 5],
      ['t2.md', 6],
    ]);
    const clusters = clusterWithMinimumFiles([...canonicalOccs, ...middleOccs, ...transitiveOccs], 2);
    expect(clusters).toHaveLength(2);
    expect(clusters[0]?.variants.map((variant) => variant.occurrences)).toEqual([
      canonicalOccs,
      middleOccs,
    ]);
    expect(clusters[0]?.variants[1]?.similarity).toBeCloseTo(24 / 42);
    expect(clusters[0]?.possiblyRelated).toHaveLength(1);
    expect(clusters[0]?.possiblyRelated[0]?.representativeOccurrence).toEqual(transitiveOccs[0]);
    expect(clusters[0]?.possiblyRelated[0]?.similarity).toBeCloseTo(16 / 42);
    expect(clusters[1]?.representativeOccurrence).toEqual(transitiveOccs[0]);
    expect(clusters[1]?.variants).toHaveLength(1);
  });

  it('lists a one-off single-occurrence variant merged into a multi-file cluster', () => {
    const shared = seg('sh', 26);
    const main = concat(shared, seg('fa', 16));
    const oneOff = concat(shared, seg('fc', 16));
    const mainOccs = occs(main, [
      ['a1.md', 0],
      ['a2.md', 1],
    ]);
    const oneOffOccs = occs(oneOff, [['only.md', 2]]);
    const clusters = clusterBlocks([...mainOccs, ...oneOffOccs], { minimumWords: 30 });
    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.variants.map((variant) => variant.occurrences)).toEqual([
      mainOccs,
      oneOffOccs,
    ]);
    expect(clusters[0]?.variants[1]?.similarity).toBeCloseTo(0.6);
  });

  it('yields nothing for a block repeated only within one file', () => {
    const words = seg('w', 32);
    expect(
      clusterBlocks([occ(words, 'only.md', 0, 1), occ(words, 'only.md', 0, 20)], { minimumWords: 30 }),
    ).toEqual([]);
  });

  it('yields nothing for a single-occurrence block', () => {
    expect(clusterBlocks([occ(seg('w', 32), 'only.md', 0)], { minimumWords: 30 })).toEqual([]);
  });

  it('yields nothing for a single-file input', () => {
    const first = seg('a', 32);
    const second = seg('b', 32);
    expect(clusterBlocks([occ(first, 'only.md', 0), occ(second, 'only.md', 0)], { minimumWords: 30 })).toEqual([]);
  });

  it('yields nothing for empty input', () => {
    expect(clusterBlocks([])).toEqual([]);
  });

  it('yields nothing for a supplied block under the default 50 words', () => {
    const words = seg('w', 49);
    expect(clusterBlocks([...occs(words, [['a.md', 0], ['b.md', 1]])], { minimumFiles: 2 })).toEqual([]);
  });

  it('discards a possibly-related entry on a single-file cluster without retargeting it', () => {
    const segA = seg('sa', 18);
    const segB = seg('sb', 18);
    const single = concat(segA, seg('ua', 24));
    const second = concat(segB, seg('ub', 24));
    const candidate = concat(segA, segB, seg('uc', 6));
    const singleOccs = [
      occ(single, 'single.md', 0, 1),
      occ(single, 'single.md', 0, 20),
      occ(single, 'single.md', 0, 40),
    ];
    const clusters = clusterWithMinimumFiles(
      [
        ...singleOccs,
        ...occs(second, [
          ['b1.md', 1],
          ['b2.md', 2],
        ]),
        ...occs(candidate, [
          ['c1.md', 3],
          ['c2.md', 4],
        ]),
      ],
      2,
    );
    expect(clusters).toHaveLength(2);
    expect(clusters.every((cluster) => cluster.possiblyRelated.length === 0)).toBe(true);
  });

  it('orders representatives by frequency then first occurrence', () => {
    const xWords = seg('x', 32);
    const yWords = seg('y', 32);
    const zWords = seg('z', 32);
    const yFirst = occ(yWords, 'y1.md', 0, 1);
    const zFirst = occ(zWords, 'z1.md', 1, 1);
    const xFirst = occ(xWords, 'x1.md', 2, 1);
    const clusters = clusterWithMinimumFiles(
      [
        yFirst,
        zFirst,
        xFirst,
        occ(yWords, 'y2.md', 0, 2),
        occ(zWords, 'z2.md', 1, 2),
        occ(xWords, 'x2.md', 2, 2),
        occ(xWords, 'x3.md', 3, 3),
      ],
      2,
    );
    expect(clusters.map((cluster) => cluster.representativeOccurrence)).toEqual([
      xFirst,
      yFirst,
      zFirst,
    ]);
  });

  it('joins the qualifying cluster with the best score', () => {
    const segA = seg('sa', 26);
    const segB = seg('sb', 34);
    const first = concat(segA, seg('ua', 16));
    const second = concat(segB, seg('ub', 8));
    const candidate = concat(segA, segB);
    const clusters = clusterBlocks([
      ...occs(first, [
        ['a1.md', 0],
        ['a2.md', 1],
        ['a3.md', 2],
      ]),
      ...occs(second, [
        ['b1.md', 3],
        ['b2.md', 4],
      ]),
      ...occs(candidate, [['c1.md', 5]]),
    ], { minimumWords: 30 });
    expect(clusters).toHaveLength(2);
    expect(clusters[0]?.variants).toHaveLength(1);
    expect(clusters[1]?.variants).toHaveLength(2);
    expect(clusters[1]?.variants[1]?.similarity).toBeCloseTo(0.8);
    expect(clusters.reduce((total, cluster) => total + cluster.variants.length, 0)).toBe(3);
  });

  it('breaks a qualifying-score tie toward the earliest-created cluster', () => {
    const segA = seg('sa', 26);
    const segB = seg('sb', 26);
    const first = concat(segA, seg('ua', 16));
    const second = concat(segB, seg('ub', 16));
    const candidate = concat(segA, segB);
    const clusters = clusterWithMinimumFiles(
      [
        ...occs(first, [
          ['a1.md', 0],
          ['a2.md', 1],
          ['a3.md', 2],
        ]),
        ...occs(second, [
          ['b1.md', 3],
          ['b2.md', 4],
        ]),
        ...occs(candidate, [['c1.md', 5]]),
      ],
      2,
    );
    expect(clusters).toHaveLength(2);
    expect(clusters[0]?.variants).toHaveLength(2);
    expect(clusters[0]?.variants[1]?.similarity).toBeCloseTo(0.6);
    expect(clusters[1]?.variants).toHaveLength(1);
  });

  it('produces identical output on a repeated call with identical input', () => {
    const segA = seg('sa', 18);
    const segB = seg('sb', 18);
    const input = [
      ...occs(concat(segA, seg('ua', 24)), [
        ['a1.md', 0],
        ['a2.md', 1],
        ['a3.md', 2],
      ]),
      ...occs(concat(segB, seg('ub', 24)), [
        ['b1.md', 3],
        ['b2.md', 4],
      ]),
      ...occs(concat(segA, segB, seg('uc', 6)), [
        ['c1.md', 5],
        ['c2.md', 6],
      ]),
    ];
    const first = clusterWithMinimumFiles(input, 2);
    expect(first).toHaveLength(3);
    expect(clusterWithMinimumFiles(input, 2)).toEqual(first);
  });

  it('yields nothing by default for a block in two files and one cluster for three files', () => {
    const words = seg('w', 52);
    expect(
      clusterBlocks([
        occ(words, 'one.md', 0),
        occ(words, 'two.md', 1),
      ]),
    ).toEqual([]);
    const clusters = clusterBlocks([
      occ(words, 'one.md', 0),
      occ(words, 'two.md', 1),
      occ(words, 'three.md', 2),
    ]);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.variants[0]?.occurrences).toHaveLength(3);
  });

  it('suppresses a three-file cluster when minimumFiles is 4', () => {
    const words = seg('w', 32);
    expect(
      clusterWithMinimumFiles(
        [
          occ(words, 'one.md', 0),
          occ(words, 'two.md', 1),
          occ(words, 'three.md', 2),
        ],
        4,
      ),
    ).toEqual([]);
    expect(
      clusterWithMinimumFiles(
        [
          occ(words, 'one.md', 0),
          occ(words, 'two.md', 1),
          occ(words, 'three.md', 2),
          occ(words, 'four.md', 3),
        ],
        4,
      ),
    ).toHaveLength(1);
  });

  it('honours minimumWords below and above the default 50', () => {
    const words49 = seg('w', 49);
    const input49 = occs(words49, [
      ['a.md', 0],
      ['b.md', 1],
    ]);
    expect(clusterBlocks(input49, { minimumFiles: 2 })).toEqual([]);
    expect(clusterBlocks(input49, { minimumFiles: 2, minimumWords: 49 })).toHaveLength(1);
    const words50 = seg('w', 50);
    const input50 = occs(words50, [
      ['a.md', 0],
      ['b.md', 1],
    ]);
    expect(clusterBlocks(input50, { minimumFiles: 2 })).toHaveLength(1);
    const words52 = seg('w', 52);
    const input52 = occs(words52, [
      ['a.md', 0],
      ['b.md', 1],
    ]);
    expect(clusterBlocks(input52, { minimumFiles: 2, minimumWords: 53 })).toEqual([]);
  });

  it('merges the cyclic pair scoring 1.0 when minimumSharedTrigrams is lowered to its 9 shared trigrams', () => {
    const pattern = seg('p', 9);
    const cyclic = (offset: number): string[] =>
      Array.from({ length: 32 }, (_, index) => pattern[(index + offset) % 9] ?? '');
    const firstOccs = occs(cyclic(0), [
      ['a1.md', 0],
      ['a2.md', 1],
    ]);
    const secondOccs = occs(cyclic(1), [['b1.md', 2]]);
    const clusters = clusterBlocks([...firstOccs, ...secondOccs], { minimumFiles: 2, minimumWords: 30, minimumSharedTrigrams: 9 });
    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.variants.map((variant) => variant.occurrences)).toEqual([firstOccs, secondOccs]);
    expect(clusters[0]?.variants[1]?.similarity).toBeCloseTo(1);
  });

  it('merges a pair scoring exactly 0.35 when mergeThreshold is lowered to 0.35', () => {
    const shared = seg('sh', 16);
    const firstOccs = occs(concat(shared, seg('fa', 26)), [
      ['a1.md', 0],
      ['a2.md', 1],
    ]);
    const secondOccs = occs(concat(shared, seg('fb', 26)), [
      ['b1.md', 2],
      ['b2.md', 3],
    ]);
    const clusters = clusterBlocks([...firstOccs, ...secondOccs], { minimumFiles: 2, minimumWords: 30, mergeThreshold: 0.35 });
    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.variants.map((variant) => variant.occurrences)).toEqual([firstOccs, secondOccs]);
    expect(clusters[0]?.variants[1]?.similarity).toBeCloseTo(0.35);
    expect(clusters[0]?.possiblyRelated).toEqual([]);
  });

  it('does not list a pair scoring exactly 0.35 as possibly related when relatedThreshold is raised to 0.36', () => {
    const shared = seg('sh', 16);
    const firstOccs = occs(concat(shared, seg('fa', 26)), [
      ['a1.md', 0],
      ['a2.md', 1],
    ]);
    const secondOccs = occs(concat(shared, seg('fb', 26)), [
      ['b1.md', 2],
      ['b2.md', 3],
    ]);
    const clusters = clusterBlocks([...firstOccs, ...secondOccs], { minimumFiles: 2, minimumWords: 30, relatedThreshold: 0.36 });
    expect(clusters).toHaveLength(2);
    expect(clusters.every((cluster) => cluster.possiblyRelated.length === 0)).toBe(true);
  });
});
