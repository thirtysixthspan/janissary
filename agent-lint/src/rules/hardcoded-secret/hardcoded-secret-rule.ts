import { positionAt } from '../../markdown/position.js';
import type { Rule } from '../../rule.js';
import { hardcodedSecretPatterns } from './hardcoded-secret-patterns.js';

export const hardcodedSecret: Rule = {
  id: 'hardcoded-secret',
  explanation: 'Instruction files must not contain API keys, tokens, or private keys.',
  check: (file, report) => {
    const offsets: number[] = [];
    for (const pattern of hardcodedSecretPatterns) {
      pattern.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(file.text)) !== null) {
        offsets.push(match.index);
        if (match[0].length === 0) {
          pattern.lastIndex += 1;
        }
      }
    }
    offsets.sort((left, right) => left - right);
    for (const offset of offsets) {
      const { line, column } = positionAt(file.text, offset);
      report(line, column, 'Possible secret found');
    }
  },
};
