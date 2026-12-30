import { JANISSARY_PREFIX, reportMissingReferences } from '../../fs/missing-references.js';
import type { FileReference } from '../../fs/missing-references.js';
import { maskCode } from '../../markdown/mask-code.js';
import { hasPlaceholder, isScriptDelimiter, referencedPaths } from '../../markdown/referenced-paths.js';
import type { Rule, RuleOptions } from '../../rule.js';
import { createJoinedPrefix } from './joined-prefix.js';
import { runsIntoValue } from './joined-suffix.js';
import { isCheckedCodePath } from './module-import.js';
import { runnerCandidates, scanRunners } from './runner-names.js';
import type { RunnerName } from './runner-names.js';

const DEFAULT_EXTENSIONS = ['.mjs', '.sh'];
const SHELL_CHARS = /[$~=:]/;
const JOINED_SHELL_CHARS = /[$=]/;
const EXTENSION_PART = /^[A-Za-z0-9_-]+$/;
const SECOND_SUFFIX = /^\.[A-Za-z0-9]/;

function isExtension(entry: unknown): entry is string {
  if (typeof entry !== 'string') {
    return false;
  }
  const [beforeDot, ...parts] = entry.split('.');
  return beforeDot === '' && parts.length > 0 && parts.every((part) => EXTENSION_PART.test(part));
}

function extensionList(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length === 0) {
    return undefined;
  }
  const extensions = value.filter((entry) => isExtension(entry));
  return extensions.length === value.length ? extensions : undefined;
}

function validateScriptOptions(options: RuleOptions): string | undefined {
  const unknown = Object.keys(options).find((key) => key !== 'extensions');
  if (unknown !== undefined) {
    return `unknown option "${unknown}"`;
  }
  if (options.extensions !== undefined && extensionList(options.extensions) === undefined) {
    return 'extensions must be a non-empty list of file extensions such as ".mjs" or ".d.ts"';
  }
  return undefined;
}

function isLiteral(token: string): boolean {
  const rest = token.startsWith(JANISSARY_PREFIX) ? token.slice(JANISSARY_PREFIX.length) : token;
  return !SHELL_CHARS.test(rest) && !hasPlaceholder(rest);
}

function createPathCheck(text: string) {
  const prefixes = {
    code: createJoinedPrefix(text, true),
    prose: createJoinedPrefix(text, false),
    runner: createJoinedPrefix(text, true),
  };
  return (token: string, offset: number, context: keyof typeof prefixes): boolean => {
    if (token.startsWith('/') || !isLiteral(token)) {
      return false;
    }
    const prefix = prefixes[context](offset);
    if (context === 'code') {
      return !prefix.includes('$') && isCheckedCodePath(text, offset, prefix);
    }
    return !JOINED_SHELL_CHARS.test(prefix);
  };
}

function hasSecondSuffix(text: string, tokenEnd: number): boolean {
  return SECOND_SUFFIX.test(text.slice(tokenEnd, tokenEnd + 2));
}

function nameReference({ name, offset, directory }: RunnerName): FileReference {
  return {
    written: name,
    offset,
    candidates: runnerCandidates(name).map((file) => `${directory}${file}`),
  };
}

function scriptReferences(text: string, extensions: string[]): FileReference[] {
  const masked = maskCode(text);
  const isCode = (offset: number): boolean => masked[offset] === ' ';
  const { names, argumentOffsets } = scanRunners(text, isCode);
  const isCheckedAt = createPathCheck(text);
  const paths = referencedPaths(text, extensions, isScriptDelimiter)
    .filter(({ token, offset }) => !argumentOffsets.has(offset) && isCheckedAt(token, offset, isCode(offset) ? 'code' : 'prose'))
    .filter(({ token, offset }) => !hasSecondSuffix(text, offset + token.length))
    .filter(({ token, offset }) => !runsIntoValue(text, offset + token.length, isCode(offset)))
    .map(({ token, offset }) => ({ written: token, offset, candidates: [token] }));
  const runnerScripts = names
    .filter(({ directory, runnerOffset }) => isCheckedAt(directory, runnerOffset, 'runner'))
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
