import { describe, expect, it } from 'vitest';
import { maskCode, maskFences } from '../../markdown/mask-code.js';
import { targetCandidates } from './target-candidates.js';
import type { Candidate } from './target-candidates.js';

function candidatesIn(text: string): Candidate[] {
  return targetCandidates(maskFences(text), maskCode(text));
}

function ofKind(candidates: readonly Candidate[], kind: Candidate['kind']): Candidate[] {
  return candidates.filter((candidate) => candidate.kind === kind);
}

describe('targetCandidates', () => {
  it('includes a referenced path token at its offset', () => {
    const text = 'See ai/tasks/shared.md for details.';
    expect(candidatesIn(text)).toEqual([
      { kind: 'path', written: 'ai/tasks/shared.md', stripped: 'ai/tasks/shared.md', offset: 4 },
    ]);
  });

  it('includes a link destination at the opening bracket offset on a later line', () => {
    const text = 'first line\nSee [the target](docs/foo.md#section) here.';
    const links = ofKind(candidatesIn(text), 'link');
    expect(links).toEqual([
      { kind: 'link', written: 'docs/foo.md#section', stripped: 'docs/foo.md', offset: text.indexOf('[') },
    ]);
  });

  it('strips a query for resolution while keeping the written destination', () => {
    const text = 'See [the target](docs/foo.md?plain=1&x=2) here.';
    expect(ofKind(candidatesIn(text), 'link')).toEqual([
      { kind: 'link', written: 'docs/foo.md?plain=1&x=2', stripped: 'docs/foo.md', offset: 4 },
    ]);
  });

  it('does not include a link destination shown inside a code span', () => {
    expect(candidatesIn('`[x](docs/foo.md)`')).toEqual([]);
  });

  it('excludes scheme, protocol-relative, anchor-only, and placeholder destinations', () => {
    const excluded = [
      '[x](https://example.com/foo.md)',
      '[x](//example.com/foo.md)',
      '[x](#foo.md)',
      '[x]({{target}}.md)',
      '[x](${target}.md)',
      '[x](<target>.md)',
    ];
    for (const text of excluded) {
      expect(ofKind(candidatesIn(text), 'link')).toEqual([]);
    }
  });

  it('includes a leading-slash link destination', () => {
    expect(ofKind(candidatesIn('[x](/docs/foo.md)'), 'link')).toEqual([
      { kind: 'link', written: '/docs/foo.md', stripped: '/docs/foo.md', offset: 0 },
    ]);
  });

  it('includes backticked and possessive bare filename tokens', () => {
    expect(candidatesIn('Run `build-a-feature.md` now.')).toEqual([
      { kind: 'bare', written: 'build-a-feature.md', stripped: 'build-a-feature.md', offset: 5 },
    ]);
    expect(candidatesIn("this overrides AGENTS.md's guidance")).toEqual(
      expect.arrayContaining([
        { kind: 'bare', written: 'AGENTS.md', stripped: 'AGENTS.md', offset: 15 },
      ]),
    );
  });

  it('does not include a path segment, placeholder tail, or suffixed bare tokens', () => {
    expect(ofKind(candidatesIn('ai/tasks/build-a-feature.md'), 'bare')).toEqual([]);
    expect(candidatesIn('see <task>.md here')).toEqual([]);
    expect(candidatesIn('see foo.mdx here')).toEqual([]);
    expect(candidatesIn('see foo.md.bar here')).toEqual([]);
    expect(candidatesIn('see a .md file here')).toEqual([]);
  });

  it('does not include a script path', () => {
    expect(candidatesIn('Run scripts/check-diff.mjs, then `scripts/pr-commit.sh`.')).toEqual([]);
  });

  it('merges the three kinds sorted by ordering offset', () => {
    const text = '`bare.md` first, then [link](docs/linked.md), then path c/d.md end.';
    const candidates = candidatesIn(text);
    const offsets = candidates.map((candidate) => candidate.offset);
    expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
    expect(candidates.map((candidate) => candidate.kind)).toEqual(['bare', 'link', 'path']);
    expect(candidates.map((candidate) => candidate.written)).toEqual([
      'bare.md',
      'docs/linked.md',
      'c/d.md',
    ]);
  });
});
