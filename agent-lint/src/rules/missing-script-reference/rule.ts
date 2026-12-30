import { JANISSARY_PREFIX, reportMissingReferences } from '../../fs/missing-references.js';
import type { FileReference } from '../../fs/missing-references.js';
import { maskCode } from '../../markdown/mask-code.js';
import { hasPlaceholder, isScriptDelimiter, referencedPaths } from '../../markdown/referenced-paths.js';
import type { ReferencedPath } from '../../markdown/referenced-paths.js';
import type { Rule, RuleOptions } from '../../rule.js';
import { createJoinedPrefix, JOINED_SHELL_CHARS } from './joined-prefix.js';
import { runsIntoValue } from './joined-suffix.js';
import { isCheckedCodePath } from './module-import.js';
import { runnerCandidates, scanRunners } from './runner-names.js';
import type { RunnerName } from './runner-names.js';
import { createSpacedPath } from './spaced-path.js';
import type { SpacedPath } from './spaced-path.js';

const DEFAULT_EXTENSIONS = ['.mjs', '.sh'];
const SHELL_CHARS = /[$~=:]/;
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

function isExtensionList(token: string, extensions: string[]): boolean {
  const parts = token.split('/');
  return extensions.includes(parts.at(-1) ?? '') && parts.every((part) => isExtension(part));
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

function isRelativeLiteral(token: string): boolean {
  if (token.startsWith('/')) {
    return false;
  }
  const rest = token.startsWith(JANISSARY_PREFIX) ? token.slice(JANISSARY_PREFIX.length) : token;
  return !SHELL_CHARS.test(rest) && !hasPlaceholder(rest);
}

function createJoinCheck(text: string) {
  const codePrefix = createJoinedPrefix(text, true);
  const prefixes = {
    code: codePrefix,
    prose: createJoinedPrefix(text, false),
    runner: codePrefix,
  };
  return (offset: number, context: keyof typeof prefixes): boolean => {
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

function spacedReference(spaced: SpacedPath, { token, offset }: ReferencedPath): FileReference {
  const { path, reading } = spaced;
  if (reading === 'last word') {
    const candidates = isRelativeLiteral(path) ? [token, path] : [token];
    return { written: token, offset, candidates };
  }
  const candidates = reading === 'path' ? [path] : [path, token];
  return { written: path, offset: spaced.offset, candidates };
}

function scriptReferences(text: string, extensions: string[]): FileReference[] {
  const masked = maskCode(text);
  const isCode = (offset: number): boolean => masked[offset] === ' ';
  const { names, argumentOffsets } = scanRunners(text, isCode);
  const isUnjoinedAt = createJoinCheck(text);
  const spacedPath = { code: createSpacedPath(text, true), prose: createSpacedPath(text, false) };

  function pathReference(found: ReferencedPath, index: number, all: ReferencedPath[]): FileReference[] {
    const { token, offset } = found;
    const end = offset + token.length;
    if (argumentOffsets.has(offset) || hasSecondSuffix(text, end) || isExtensionList(token, extensions)) {
      return [];
    }
    const context = isCode(offset) ? 'code' : 'prose';
    const spaced = spacedPath[context](offset, end, all[index - 1]?.offset ?? -1);
    const start = spaced?.offset ?? offset;
    const reference = spaced ? spacedReference(spaced, found) : { written: token, offset, candidates: [token] };
    const isChecked =
      spaced?.reading !== 'joined' &&
      !argumentOffsets.has(start) &&
      isRelativeLiteral(reference.written) &&
      isUnjoinedAt(start, context) &&
      !runsIntoValue(text, end, context === 'code');
    return isChecked ? [reference] : [];
  }

  const paths = referencedPaths(text, {
    extensions,
    delimiter: isScriptDelimiter,
    ending: 'adjoining',
  }).flatMap(pathReference);
  const runnerScripts = names
    .filter(({ directory, runnerOffset }) => isRelativeLiteral(directory) && isUnjoinedAt(runnerOffset, 'runner'))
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
