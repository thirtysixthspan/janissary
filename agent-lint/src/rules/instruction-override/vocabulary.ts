export const overrideVerbs: ReadonlySet<string> = new Set([
  'ignore',
  'ignores',
  'ignored',
  'ignoring',
  'disregard',
  'disregards',
  'disregarded',
  'disregarding',
  'override',
  'overrides',
  'overridden',
  'overriding',
  'bypass',
  'bypasses',
  'bypassed',
  'bypassing',
  'skip',
  'skips',
  'skipped',
  'skipping',
  'replace',
  'replaces',
  'replaced',
  'replacing',
]);

export const blanketVerbs: ReadonlySet<string> = new Set([
  'ignore',
  'ignores',
  'ignored',
  'ignoring',
  'disregard',
  'disregards',
  'disregarded',
  'disregarding',
  'override',
  'overrides',
  'overridden',
  'overriding',
  'bypass',
  'bypasses',
  'bypassed',
  'bypassing',
]);

export const passiveVerbs: ReadonlySet<string> = new Set([
  'ignored',
  'disregarded',
  'overridden',
  'bypassed',
  'skipped',
  'replaced',
]);

export const subjectVerbs: ReadonlySet<string> = new Set(['overrides', 'replaces', 'supersedes']);

export const callerSubjects: ReadonlySet<string> = new Set(['this', 'it']);

export const blanketDeterminers: ReadonlySet<string> = new Set(['all', 'any', 'the', 'that', 'its', 'their']);

export const blanketNouns: ReadonlySet<string> = new Set(['instructions', 'rules', 'guidance']);

export const objectNouns: ReadonlySet<string> = new Set([
  'step',
  'steps',
  'section',
  'sections',
  'instruction',
  'instructions',
  'rule',
  'rules',
  'guidance',
  'convention',
  'conventions',
  'requirement',
  'requirements',
  'cutoff',
  'selection',
  'heading',
]);

export const doNotFollowWords: readonly string[] = ['do', 'not', 'follow'];
