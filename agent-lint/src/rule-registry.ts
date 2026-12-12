import { brokenRelativeLink } from './rules/broken-relative-link.js';
import { duplicateBlockAcrossFiles } from './rules/duplicate-block-across-files/duplicate-block-across-files.js';
import { duplicateInstruction } from './rules/duplicate-instruction.js';
import { emptyLinkDestination } from './rules/empty-link-destination.js';
import { fillerPhrase } from './rules/filler-phrase.js';
import { genericInstruction } from './rules/generic-instruction.js';
import { hardcodedSecret } from './rules/hardcoded-secret/hardcoded-secret.js';
import { invisibleUnicode } from './rules/invisible-unicode.js';
import { placeholderMarker } from './rules/placeholder-marker.js';
import { unclosedCodeFence } from './rules/unclosed-code-fence.js';
import type { Rule, Severity } from './rule.js';

export const ruleRegistry: Record<string, Rule> = {
  'broken-relative-link': brokenRelativeLink,
  'unclosed-code-fence': unclosedCodeFence,
  'empty-link-destination': emptyLinkDestination,
  'placeholder-marker': placeholderMarker,
  'invisible-unicode': invisibleUnicode,
  'hardcoded-secret': hardcodedSecret,
  'duplicate-instruction': duplicateInstruction,
  'duplicate-block-across-files': duplicateBlockAcrossFiles,
  'filler-phrase': fillerPhrase,
  'generic-instruction': genericInstruction,
};

/**
 * Severities used when files are named on the command line with no
 * `--config`. A registered rule missing from this map runs at `warn`.
 */
export const defaultRuleSeverities: Partial<Record<string, Exclude<Severity, 'off'>>> = {
  'broken-relative-link': 'error',
  'unclosed-code-fence': 'error',
  'empty-link-destination': 'error',
  'placeholder-marker': 'error',
  'invisible-unicode': 'error',
  'hardcoded-secret': 'error',
  'duplicate-instruction': 'warn',
  'duplicate-block-across-files': 'warn',
  'filler-phrase': 'warn',
  'generic-instruction': 'warn',
};
