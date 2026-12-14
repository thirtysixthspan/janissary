import { linkDestinations } from '../../markdown/link-destinations.js';
import { referencedPaths } from '../../markdown/referenced-paths.js';

export type CandidateKind = 'path' | 'link' | 'bare';

export interface Candidate {
  kind: CandidateKind;
  written: string;
  stripped: string;
  offset: number;
}

interface RankedCandidate extends Candidate {
  rank: number;
  sequence: number;
}

const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]{1,31}:/;
const BARE_TOKEN = /(?<![A-Za-z0-9_.<>\/-])(?<token>[A-Za-z0-9_.-]+\.md)(?![A-Za-z0-9_./-])/dgu;
const KIND_RANK: Record<CandidateKind, number> = { path: 0, link: 1, bare: 2 };

function strippedForm(value: string): string {
  const query = value.indexOf('?');
  const fragment = value.indexOf('#');
  let end = value.length;
  if (query !== -1) {
    end = Math.min(end, query);
  }
  if (fragment !== -1) {
    end = Math.min(end, fragment);
  }
  return value.slice(0, end);
}

function hasPlaceholder(destination: string): boolean {
  const angle = destination.indexOf('<');
  if (angle !== -1 && destination.indexOf('>', angle + 1) !== -1) {
    return true;
  }
  const braces = destination.indexOf('{{');
  if (braces !== -1 && destination.indexOf('}}', braces + 2) !== -1) {
    return true;
  }
  const dollar = destination.indexOf('${');
  return dollar !== -1 && destination.indexOf('}', dollar + 2) !== -1;
}

function isLinkCandidate(destination: string): boolean {
  if (hasPlaceholder(destination)) {
    return false;
  }
  if (SCHEME.test(destination) || destination.startsWith('//') || destination.startsWith('#')) {
    return false;
  }
  return strippedForm(destination).endsWith('.md');
}

function offsetForLineColumn(slice: string, line: number, column: number): number {
  let start = 0;
  for (let index = 1; index < line; index += 1) {
    const newline = slice.indexOf('\n', start);
    if (newline === -1) {
      return slice.length;
    }
    start = newline + 1;
  }
  return start + column - 1;
}

function hasNameBeforeSuffix(token: string): boolean {
  const prefix = token.slice(0, -'.md'.length);
  return /[A-Za-z0-9_-]/.test(prefix);
}

export function targetCandidates(fenceMaskedSlice: string, codeMaskedSlice: string): Candidate[] {
  const ranked: RankedCandidate[] = [];
  let sequence = 0;
  const push = (candidate: Candidate): void => {
    ranked.push({ ...candidate, rank: KIND_RANK[candidate.kind], sequence });
    sequence += 1;
  };
  for (const pathToken of referencedPaths(fenceMaskedSlice)) {
    push({
      kind: 'path',
      written: pathToken.token,
      stripped: strippedForm(pathToken.token),
      offset: pathToken.offset,
    });
  }
  for (const link of linkDestinations(codeMaskedSlice)) {
    if (!isLinkCandidate(link.destination)) {
      continue;
    }
    push({
      kind: 'link',
      written: link.destination,
      stripped: strippedForm(link.destination),
      offset: offsetForLineColumn(codeMaskedSlice, link.line, link.column),
    });
  }
  for (const match of fenceMaskedSlice.matchAll(BARE_TOKEN)) {
    const token = match.groups?.token ?? '';
    const tokenOffset = match.indices?.groups?.token?.[0];
    if (tokenOffset === undefined || !hasNameBeforeSuffix(token)) {
      continue;
    }
    push({ kind: 'bare', written: token, stripped: strippedForm(token), offset: tokenOffset });
  }
  ranked.sort((a, b) => a.offset - b.offset || a.rank - b.rank || a.sequence - b.sequence);
  return ranked.map((candidate) => ({
    kind: candidate.kind,
    written: candidate.written,
    stripped: candidate.stripped,
    offset: candidate.offset,
  }));
}
