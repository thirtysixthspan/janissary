import { unclosedFenceOffset } from '../../markdown/mask-code.js';
import { positionAt } from '../../markdown/position.js';
import type { Rule } from '../../rule.js';

export const unclosedCodeFence: Rule = {
  id: 'unclosed-code-fence',
  explanation: 'Every fenced code block must be closed.',
  check: (file, report) => {
    const offset = unclosedFenceOffset(file.text);
    if (offset === null) {
      return;
    }
    const { line, column } = positionAt(file.text, offset);
    report(line, column, 'Code fence is never closed; the rest of the file is treated as code');
  },
};
