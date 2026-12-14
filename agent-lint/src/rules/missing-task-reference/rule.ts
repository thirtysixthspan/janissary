import path from 'node:path';
import { checkExactPath } from '../../fs/exact-path.js';
import { resolveDestination, toAbsolute } from '../../fs/resolve-path.js';
import { maskFences } from '../../markdown/mask-code.js';
import { positionAt } from '../../markdown/position.js';
import { referencedPaths } from '../../markdown/referenced-paths.js';
import type { LintFile, Rule } from '../../rule.js';

const JANISSARY_PREFIX = '$janissary/';

interface TokenBase {
  baseDir: string;
  tokenForBase: string;
}

function tokenBases(file: LintFile, token: string): TokenBase[] {
  if (token.startsWith('/')) {
    return [{ baseDir: file.configDir, tokenForBase: token }];
  }
  if (token.startsWith(JANISSARY_PREFIX)) {
    return [{ baseDir: file.configDir, tokenForBase: token.slice(JANISSARY_PREFIX.length) }];
  }
  return [
    { baseDir: file.configDir, tokenForBase: token },
    { baseDir: path.dirname(file.absolutePath), tokenForBase: token },
  ];
}

function isFound(file: LintFile, base: TokenBase): boolean {
  const resolved = resolveDestination(base.baseDir, base.tokenForBase);
  return checkExactPath(file.configDir, toAbsolute(resolved.segments)).status === 'found';
}

export const missingTaskReference: Rule = {
  id: 'missing-task-reference',
  explanation: 'A file referenced in backticks or by an execute or read instruction must exist.',
  check: (file, report) => {
    const text = maskFences(file.text);
    for (const { token, offset } of referencedPaths(text)) {
      if (tokenBases(file, token).some((base) => isFound(file, base))) {
        continue;
      }
      const { line, column } = positionAt(text, offset);
      report(line, column, `Referenced file not found: ${token}`);
    }
  },
};
