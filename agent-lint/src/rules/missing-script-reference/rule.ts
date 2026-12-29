import { JANISSARY_PREFIX, reportMissingReferences } from '../../fs/missing-references.js';
import type { FileReference } from '../../fs/missing-references.js';
import { maskCode } from '../../markdown/mask-code.js';
import { hasPlaceholder, referencedPaths } from '../../markdown/referenced-paths.js';
import type { Rule, RuleOptions } from '../../rule.js';
import { joinedPrefix } from './joined-prefix.js';
import { runnerArgumentOffsets, runnerNames } from './runner-names.js';
import type { RunnerName } from './runner-names.js';

const DEFAULT_EXTENSIONS = ['.mjs', '.sh'];
const RUNNER_FILE = 'run.mjs';
const SHELL_CHARS = /[$~=:]/;
const JOINED_SHELL_CHARS = /[$=]/;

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

function isCheckedAt(text: string, token: string, offset: number): boolean {
  return (
    !token.startsWith('/') &&
    isLiteral(token) &&
    !JOINED_SHELL_CHARS.test(joinedPrefix(text, offset))
  );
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
  const argumentOffsets = runnerArgumentOffsets(text);
  const paths = referencedPaths(text, extensions)
    .filter(({ token, offset }) => isCheckedAt(text, token, offset) && !argumentOffsets.has(offset))
    .map(({ token, offset }) => ({ written: token, offset, candidates: [token] }));
  const runnerScripts = names
    .filter(({ runner, runnerOffset }) => isCheckedAt(text, runner, runnerOffset))
    .map(nameReference);
  return [...paths, ...runnerScripts].sort((a, b) => a.offset - b.offset);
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
