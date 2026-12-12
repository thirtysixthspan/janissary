import { brokenRelativeLink } from './rules/broken-relative-link.js';
import { duplicateInstruction } from './rules/duplicate-instruction.js';
import { emptyLinkDestination } from './rules/empty-link-destination.js';
import { fillerPhrase } from './rules/filler-phrase.js';
import { genericInstruction } from './rules/generic-instruction.js';
import { hardcodedSecret } from './rules/hardcoded-secret.js';
import { invisibleUnicode } from './rules/invisible-unicode.js';
import { placeholderMarker } from './rules/placeholder-marker.js';
import { unclosedCodeFence } from './rules/unclosed-code-fence.js';
import type { Rule } from './rule.js';

export const ruleRegistry: Record<string, Rule> = {
  'broken-relative-link': brokenRelativeLink,
  'unclosed-code-fence': unclosedCodeFence,
  'empty-link-destination': emptyLinkDestination,
  'placeholder-marker': placeholderMarker,
  'invisible-unicode': invisibleUnicode,
  'hardcoded-secret': hardcodedSecret,
  'duplicate-instruction': duplicateInstruction,
  'filler-phrase': fillerPhrase,
  'generic-instruction': genericInstruction,
};
