import { positionAt } from '../../markdown/position.js';
import type { Rule } from '../../rule.js';
import { npmInvocations } from './invocations.js';
import { loadScriptNames } from './manifest.js';

export const missingPackageScript: Rule = {
  id: 'missing-package-script',
  explanation: 'An npm script named in an instruction file must exist in package.json',
  check: (file, report) => {
    for (const invocation of npmInvocations(file.text)) {
      const scripts = loadScriptNames(file.configDir, invocation.prefix);
      if (scripts === null || scripts.has(invocation.name)) {
        continue;
      }
      const { line, column } = positionAt(file.text, invocation.offset);
      report(line, column, `Package script not found: ${invocation.name}`);
    }
  },
};
