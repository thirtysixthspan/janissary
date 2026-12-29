import { brokenRelativeLink } from './rules/broken-relative-link/rule.js';
import { duplicateBlockAcrossFiles } from './rules/duplicate-block-across-files/rule.js';
import { duplicateInstruction } from './rules/duplicate-instruction/rule.js';
import { emptyLinkDestination } from './rules/empty-link-destination/rule.js';
import { fillerPhrase } from './rules/filler-phrase/rule.js';
import { genericInstruction } from './rules/generic-instruction/rule.js';
import { hardcodedSecret } from './rules/hardcoded-secret/rule.js';
import { instructionOverride } from './rules/instruction-override/rule.js';
import { invisibleUnicode } from './rules/invisible-unicode.js';
import { missingPackageScript } from './rules/missing-package-script/rule.js';
import { missingScriptReference } from './rules/missing-script-reference/rule.js';
import { missingTaskReference } from './rules/missing-task-reference/rule.js';
import { overlongInstruction } from './rules/overlong-instruction/rule.js';
import { placeholderMarker } from './rules/placeholder-marker/rule.js';
import { unclosedCodeFence } from './rules/unclosed-code-fence/rule.js';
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
  'missing-task-reference': missingTaskReference,
  'missing-script-reference': missingScriptReference,
  'missing-package-script': missingPackageScript,
  'instruction-override': instructionOverride,
  'overlong-instruction': overlongInstruction,
};

/**
 * Severities used when files are named on the command line with no
 * `--config`. A registered rule missing from this map runs at `error`.
 */
export const defaultRuleSeverities: Partial<Record<string, Exclude<Severity, 'off'>>> = {
  'broken-relative-link': 'error',
  'unclosed-code-fence': 'error',
  'empty-link-destination': 'error',
  'placeholder-marker': 'error',
  'invisible-unicode': 'error',
  'hardcoded-secret': 'error',
  'duplicate-instruction': 'error',
  'duplicate-block-across-files': 'error',
  'filler-phrase': 'error',
  'generic-instruction': 'error',
  'missing-task-reference': 'error',
  'missing-script-reference': 'error',
  'missing-package-script': 'error',
  'instruction-override': 'error',
  'overlong-instruction': 'error',
};
