import { reportMissingReferences } from '../../fs/missing-references.js';
import { maskFences } from '../../markdown/mask-code.js';
import { referencedPaths } from '../../markdown/referenced-paths.js';
import type { Rule } from '../../rule.js';

export const missingTaskReference: Rule = {
  id: 'missing-task-reference',
  explanation: 'A file referenced in backticks or by an execute or read instruction must exist.',
  check: (file, report) => {
    const references = referencedPaths(maskFences(file.text)).map(({ token, offset }) => ({
      written: token,
      offset,
      candidates: [token],
    }));
    reportMissingReferences({
      file,
      references,
      messagePrefix: 'Referenced file not found: ',
      requireRegularFile: false,
      report,
    });
  },
};
