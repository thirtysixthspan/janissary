import { JANISSARY_PREFIX, reportMissingReferences } from '../../fs/missing-references.js';
import type { FileReference } from '../../fs/missing-references.js';
import { maskCode } from '../../markdown/mask-code.js';
import { hasPlaceholder, referencedPaths } from '../../markdown/referenced-paths.js';
import type { Rule, RuleOptions } from '../../rule.js';
import { runnerNames } from './runner-names.js';
import type { RunnerName } from './runner-names.js';

const DEFAULT_EXTENSIONS = ['.mjs', '.sh'];
const RUNNER_FILE = 'run.mjs';
const SHELL_CHARS = /[$~=:]/;

function extensionList(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length === 0) {
    return undefined;
  }
  const extensions = value.filter(
    (entry): entry is string => typeof entry === 'string' && entry.startsWith('.'),
  );
  return extensions.length === value.length ? extensions : undefined;
}

function validateScriptOptions(options: RuleOptions): string | undefined {
  const unknown = Object.keys(options).find((key) => key !== 'extensions');
  if (unknown !== undefined) {
    return `unknown option "${unknown}"`;
  }
  if (options.extensions !== undefined && extensionList(options.extensions) === undefined) {
    return 'extensions must be a non-empty list of strings starting with "."';
  }
  return undefined;
}

function isLiteral(token: string): boolean {
  const rest = token.startsWith(JANISSARY_PREFIX) ? token.slice(JANISSARY_PREFIX.length) : token;
  return !SHELL_CHARS.test(rest) && !hasPlaceholder(rest);
}

function nameReference({ name, offset, runner }: RunnerName): FileReference {
  const directory = runner.slice(0, -RUNNER_FILE.length);
  return {
    written: name,
    offset,
    candidates: [`${name}.mjs`, `${name}.sh`, name].map((file) => `${directory}${file}`),
  };
}

function scriptReferences(text: string, extensions: string[]): FileReference[] {
  const masked = maskCode(text);
  const names = runnerNames(text).filter(({ offset }) => masked[offset] === ' ');
  const nameOffsets = new Set(names.map(({ offset }) => offset));
  const paths = referencedPaths(text, extensions)
    .filter(({ token, offset }) => isLiteral(token) && !nameOffsets.has(offset))
    .map(({ token, offset }) => ({ written: token, offset, candidates: [token] }));
  return [...paths, ...names.filter(({ runner }) => isLiteral(runner)).map(nameReference)].sort(
    (a, b) => a.offset - b.offset,
  );
}

export const missingScriptReference: Rule = {
  id: 'missing-script-reference',
  explanation: 'A script named in an instruction file must exist.',
  validateOptions: validateScriptOptions,
  check: (file, report, options) => {
    reportMissingReferences({
      file,
      references: scriptReferences(
        file.text,
        extensionList(options?.extensions) ?? DEFAULT_EXTENSIONS,
      ),
      messagePrefix: 'Script not found: ',
      requireRegularFile: true,
      report,
    });
  },
};
