import { linkDestinations } from '../../markdown/link-destinations.js';
import { maskCode } from '../../markdown/mask-code.js';
import type { Rule } from '../../rule.js';

const PLACEHOLDERS = new Set(['TODO', 'TBD', 'FIXME', 'XXX', 'PLACEHOLDER', '.']);

export const emptyLinkDestination: Rule = {
  id: 'empty-link-destination',
  explanation: 'A Markdown link must have a real destination.',
  check: (file, report) => {
    for (const entry of linkDestinations(maskCode(file.text))) {
      if (entry.label === '//') {
        continue;
      }
      const trimmed = entry.destination.trim();
      if (trimmed === '' || trimmed === '#' || PLACEHOLDERS.has(trimmed)) {
        report(
          entry.line,
          entry.column,
          `Link destination is empty or a placeholder: ${entry.destination}`,
        );
      }
    }
  },
};
