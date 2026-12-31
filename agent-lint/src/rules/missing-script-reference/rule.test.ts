import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ruleRegistry } from '../../rule-registry.js';
import { runCli } from '../../run-cli.js';

const fixtureDir = path.resolve(import.meta.dirname, 'fixtures');
const explanation = 'A script named in an instruction file must exist.';

interface Violation {
  ruleId: string;
  explanation: string;
  file: string;
  line: number;
  column: number;
  severity: string;
  message: string;
}

function run(args: string[], cwd = fixtureDir, readFile = (absolutePath: string) => readFileSync(absolutePath, 'utf8')) {
  const out: string[] = [];
  const err: string[] = [];
  const code = runCli(args, cwd, ruleRegistry, {
    readFile,
    writeOut: (line) => out.push(line),
    writeErr: (line) => err.push(line),
  });
  return { code, violations: out.map((line) => JSON.parse(line) as Violation), out, err };
}

function violation(file: string, line: number, column: number, message: string): Violation {
  return { ruleId: 'missing-script-reference', explanation, file, line, column, severity: 'error', message };
}

function atLines(file: string, first: number, last = first): Violation[] {
  return run([]).violations.filter(
    (entry) => entry.file === file && entry.line >= first && entry.line <= last,
  );
}

function runWithRuleSetting(setting: Record<string, unknown>, text = '`missing/a.mjs`\n') {
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-lint-missing-script-reference-'));
  try {
    writeFileSync(path.join(dir, 'main.md'), text);
    writeFileSync(
      path.join(dir, 'agent-lint.config.json'),
      JSON.stringify({
        files: ['main.md'],
        rules: { 'missing-script-reference': { severity: 'error', ...setting } },
      }),
    );
    const { code, out, err } = run([], dir);
    return { code, out, err };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function configError(detail: string) {
  const message = `invalid option for rule "missing-script-reference": ${detail}`;
  return { code: 2, out: [], err: [`${JSON.stringify({ error: 'config', message })}\n`] };
}

describe('missing-script-reference rule', () => {
  beforeEach(() => {
    vi.stubEnv('janissary', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('exits 1 and reports missing paths in prose with the seven NDJSON fields', () => {
    const { code, err } = run([]);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(atLines('main.md', 3)).toEqual([
      violation('main.md', 3, 5, 'Script not found: missing/prose.mjs'),
      violation('main.md', 3, 27, 'Script not found: missing/prose.sh'),
    ]);
  });

  it('reports missing paths in inline code', () => {
    expect(atLines('main.md', 4)).toEqual([
      violation('main.md', 4, 2, 'Script not found: missing/span.mjs'),
      violation('main.md', 4, 25, 'Script not found: missing/span.sh'),
    ]);
  });

  it('reports missing paths inside a fenced code block', () => {
    expect(atLines('main.md', 5, 8)).toEqual([
      violation('main.md', 6, 6, 'Script not found: missing/fenced.mjs'),
      violation('main.md', 7, 6, 'Script not found: missing/fenced.sh'),
    ]);
  });

  it('reports each occurrence of the same missing path', () => {
    expect(atLines('main.md', 9)).toEqual([
      violation('main.md', 9, 2, 'Script not found: missing/twice.mjs'),
      violation('main.md', 9, 26, 'Script not found: missing/twice.mjs'),
    ]);
  });

  it('passes existing paths in the plain, ./, ../, and $janissary/ forms', () => {
    expect(atLines('main.md', 10)).toEqual([]);
    expect(atLines('sub/page.md', 1)).toEqual([]);
  });

  it('reports a missing $janissary/ or ../ path as written', () => {
    expect(atLines('main.md', 11)).toEqual([
      violation('main.md', 11, 2, 'Script not found: $janissary/missing/build.mjs'),
    ]);
    expect(atLines('sub/page.md', 2)).toEqual([
      violation('sub/page.md', 2, 2, 'Script not found: ../missing/up.mjs'),
    ]);
  });

  it('reports a path that names a directory', () => {
    expect(atLines('main.md', 12)).toEqual([
      violation('main.md', 12, 2, 'Script not found: tools/folder.mjs'),
    ]);
  });

  it('does not report a bare file name', () => {
    expect(atLines('main.md', 13)).toEqual([]);
  });

  it.each([
    ['in plain text', 'Filter to files with .mjs/.sh extensions'],
    ['at the end of a sentence', 'The rule checks .mjs/.sh.'],
    ['in a code span', 'Filter to `.mjs/.sh` files'],
    ['in reverse order in a fence', '```bash\n# lists .sh/.mjs files\n```'],
    ['at the end of a quoted phrase', 'It says "files with .mjs/.sh" there.'],
    ['that starts with an unchecked extension', 'Lint the .js/.cjs/.mjs files'],
  ])('does not report a list of extensions %s', (_, text) => {
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it.each([
    ['a named folder before a bare extension', 'missing/.sh'],
    ['a dot folder before a bare extension', './.sh'],
    ['a named script in a hidden folder', '.config/x.sh'],
    ['a hidden script in a hidden folder', '.config/.setup.sh'],
  ])('reports only %s after a list of extensions', (_, missing) => {
    const text = `Of the .mjs/.sh files, run ${missing} first.`;
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 1, 28, `Script not found: ${missing}`),
    ]);
  });

  it('does not report a path holding a placeholder or glob character', () => {
    expect(atLines('main.md', 14)).toEqual([]);
  });

  it('does not report a path the shell fills in', () => {
    expect(atLines('main.md', 15)).toEqual([]);
  });

  it('does not report an option value or a git revision path', () => {
    expect(atLines('main.md', 16)).toEqual([]);
  });

  it('skips a gitignored path and reports the missing paths around it', () => {
    expect(atLines('main.md', 17, 19)).toEqual([
      violation('main.md', 17, 2, 'Script not found: missing/a.mjs'),
      violation('main.md', 19, 2, 'Script not found: missing/c.mjs'),
    ]);
  });

  it('skips a missing runner name when Git ignores only its .sh candidate', () => {
    const text = '`./scripts/run.mjs generated`';
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it('keeps a NUL in a missing script path from breaking ignore filtering for another path', () => {
    const text = 'missing/a\0/outside.sh\nignored/b.mjs\n';
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 1, 1, 'Script not found: missing/a\0/outside.sh'),
    ]);
  });

  it('adds the on-disk path when a path differs only in letter case', () => {
    expect(atLines('main.md', 20)).toEqual([
      violation(
        'main.md',
        20,
        2,
        'Script not found: ./Tools/Build.mjs (case differs from ./tools/build.mjs)',
      ),
    ]);
  });

  it('passes a runner name that exists as .mjs, as .sh, or by its exact name', () => {
    expect(atLines('main.md', 21)).toEqual([]);
    expect(atLines('sub/page.md', 3)).toEqual([]);
  });

  it('reports a missing runner name in inline code and in a fence at the name', () => {
    expect(atLines('main.md', 22)).toEqual([
      violation('main.md', 22, 20, 'Script not found: check-dif'),
    ]);
    expect(atLines('main.md', 23, 25)).toEqual([
      violation('main.md', 24, 28, 'Script not found: check-dif'),
    ]);
  });

  it('does not read a runner name in plain text', () => {
    expect(atLines('main.md', 26)).toEqual([]);
  });

  it('reports a runner name that matches only a directory, without a case hint', () => {
    expect(atLines('main.md', 27)).toEqual([violation('main.md', 27, 20, 'Script not found: e2e')]);
    expect(atLines('main.md', 33)).toEqual([violation('main.md', 33, 20, 'Script not found: E2E')]);
  });

  it('checks a runner name shaped like a path only as a runner name', () => {
    expect(atLines('main.md', 28)).toEqual([]);
  });

  it('reports a missing nested runner name once at its first character', () => {
    const text = '`./scripts/run.mjs e2e/gone.mjs`';
    const { violations } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(violations).toEqual([
      violation('main.md', 1, 20, 'Script not found: e2e/gone.mjs'),
    ]);
  });

  it.each([
    ['a missing name', 'check-dif'],
    ['a missing name shaped like a path', 'e2e/gone.mjs'],
  ])('reports %s on the line after a continued runner', (_, name) => {
    const text = '```bash\n./scripts/run.mjs \\\n  ' + name + ' \\\n  --quiet\n```';
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 3, 3, `Script not found: ${name}`),
    ]);
  });

  it.each([
    ['an existing name', 'check-diff'],
    ['an existing name shaped like a path', 'e2e/session.mjs'],
    ['a quoted path', '"missing/x.sh"'],
    ['a quoted path that holds a space', '"my dir/x.sh"'],
    ['a path that runs into a variable', 'missing/x.sh$SUFFIX'],
  ])('does not report %s on the line after a continued runner', (_, argument) => {
    const text = '```bash\n./scripts/run.mjs \\\n  ' + argument + '\n```';
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it.each([
    ['a continued runner and its name', '```bash\n./scripts/run.mjs \\\n  check-diff \\\n  missing/x.sh\n```', 4, 3],
    ['a continued runner that is an operand', '```bash\ngit add scripts/run.mjs \\\n  missing/x.sh\n```', 3, 3],
    ['a runner and a Markdown line break in prose', 'Use ./scripts/run.mjs \\\nmissing/x.sh', 2, 1],
  ])('reports a missing path on the line after %s', (_, text, line, column) => {
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', line, column, 'Script not found: missing/x.sh'),
    ]);
  });

  it('adds the on-disk path after the written runner prefix when a name differs only in case', () => {
    expect(atLines('main.md', 29, 30)).toEqual([
      violation(
        'main.md',
        29,
        20,
        'Script not found: Check-Diff (case differs from ./scripts/check-diff.mjs)',
      ),
      violation(
        'main.md',
        30,
        29,
        'Script not found: Check-Diff (case differs from $janissary/scripts/check-diff.mjs)',
      ),
    ]);
  });

  it('adds the on-disk path when a name differs only in case from a .sh or exact-name script', () => {
    expect(atLines('main.md', 60, 61)).toEqual([
      violation(
        'main.md',
        60,
        20,
        'Script not found: Pr-Commit (case differs from ./scripts/pr-commit.sh)',
      ),
      violation('main.md', 61, 20, 'Script not found: Plain (case differs from ./scripts/plain)'),
    ]);
  });

  it('reports missing paths and runner names on one line in text order', () => {
    expect(atLines('main.md', 31)).toEqual([
      violation('main.md', 31, 7, 'Script not found: missing/first.sh'),
      violation('main.md', 31, 45, 'Script not found: check-dif'),
      violation('main.md', 31, 63, 'Script not found: missing/last.sh'),
    ]);
  });

  it('does not report a name after a runner whose directory the shell fills in', () => {
    expect(atLines('main.md', 32)).toEqual([]);
  });

  it('does not report a path that runs into a variable', () => {
    expect(atLines('main.md', 34)).toEqual([]);
  });

  it('does not report a quoted option value joined with an equals sign', () => {
    expect(atLines('main.md', 35)).toEqual([]);
  });

  it('does not report a runner name that runs into a quoted variable', () => {
    expect(atLines('main.md', 36)).toEqual([]);
  });

  it('reports a quoted path that is not joined to a shell value on its line', () => {
    expect(atLines('main.md', 37, 39)).toEqual([
      violation('main.md', 37, 15, 'Script not found: missing/x.sh'),
      violation('main.md', 38, 12, 'Script not found: missing/x.mjs'),
      violation('main.md', 39, 27, 'Script not found: missing/x.mjs'),
    ]);
  });

  it('reports a path after an option and a space', () => {
    expect(atLines('main.md', 40)).toEqual([
      violation('main.md', 40, 10, 'Script not found: missing/x.sh'),
      violation('main.md', 40, 46, 'Script not found: missing/x.sh'),
    ]);
  });

  it('does not check a path-shaped word after the runner in plain text', () => {
    expect(atLines('main.md', 41)).toEqual([]);
  });

  it('does not check a quoted runner name as a path', () => {
    expect(atLines('main.md', 42)).toEqual([]);
  });

  it('does not check a runner name that runs into a variable or placeholder as a path', () => {
    expect(atLines('main.md', 43)).toEqual([]);
  });

  it('does not check a runner argument starting with ./ as a path', () => {
    expect(atLines('main.md', 44)).toEqual([]);
  });

  it('reports a missing path near a runner that is not its first argument', () => {
    expect(atLines('main.md', 45, 47)).toEqual([
      violation('main.md', 45, 31, 'Script not found: missing/x.sh'),
      violation('main.md', 45, 74, 'Script not found: missing/x.sh'),
      violation('main.md', 46, 24, 'Script not found: missing/x.sh'),
      violation('main.md', 47, 1, 'Script not found: missing/x.sh'),
    ]);
  });

  it('leaves a sentence-ending period out of a runner name', () => {
    expect(atLines('main.md', 48, 51)).toEqual([
      violation('main.md', 50, 30, 'Script not found: check-dif'),
    ]);
  });

  it('does not report an absolute path, and reports a relative one beside it', () => {
    expect(atLines('main.md', 52, 55)).toEqual([
      violation('main.md', 53, 59, 'Script not found: missing/x.sh'),
    ]);
  });

  it('does not report a name after an absolute runner path, and reports a later relative path', () => {
    expect(atLines('main.md', 56)).toEqual([
      violation('main.md', 56, 71, 'Script not found: missing/x.sh'),
    ]);
  });

  it('does not report a relative path joined to a shell value', () => {
    expect(atLines('main.md', 57)).toEqual([]);
  });

  it('does not report a name after a relative runner path joined to a shell value', () => {
    expect(atLines('main.md', 58)).toEqual([]);
  });

  it('does not report a runner name in a quoted option value before a joined path on one line', () => {
    const text = '`LOG="scripts/run.mjs check-dif" $dir"missing/x.sh"`';
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it.each([
    ['a quoted variable', '"$janissary"/scripts/run.mjs e2e/gone.mjs'],
    ['a quoted variable and slash', '"$dir/"scripts/run.mjs e2e/gone.mjs'],
    ['a substitution', '$(pwd)/scripts/run.mjs e2e/gone.mjs'],
    ['a quoted substitution', '"$(dirname "$0")"/scripts/run.mjs e2e/gone.mjs'],
    ['a substitution in the same quotes', '"$(dirname "$0")/scripts/run.mjs" e2e/gone.mjs'],
    ['a quoted variable before its own quotes', '"$dir"/"scripts/run.mjs" e2e/gone.mjs'],
    ['a quoted variable after node', 'node "$dir"/scripts/run.mjs e2e/gone.mjs'],
    ['a quoted variable in a single-quoted command', `bash -c '"$dir"/scripts/run.mjs e2e/gone.mjs'`],
    ['a substitution in a double-quoted command', 'bash -c "$(pwd)/scripts/run.mjs e2e/gone.mjs"'],
    ['a quoted literal directory', '"my dir/"scripts/run.mjs check-dif'],
  ])('does not check the first argument after a runner joined to %s', (_, command) => {
    const text = '`' + command + '`';
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it.each([
    ['a joined runner that is an operand', 'git add "$dir"/scripts/run.mjs missing/x.sh', 33],
    ['a runner joined to a substitution that is an operand', 'cp $(pwd)/scripts/run.mjs missing/x.sh', 28],
    ['a quoted joined runner that is an operand', 'cp "$(pwd)/scripts/run.mjs" missing/x.sh', 30],
    ['a quoted command ending in a joined runner', 'bash -c "node $(pwd)/scripts/run.mjs" missing/x.sh', 40],
    ['the first argument of a joined runner', '"$dir"/scripts/run.mjs e2e/gone.mjs missing/x.sh', 38],
  ])('reports a missing path after %s', (_, command, column) => {
    const text = '`' + command + '`';
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 1, column, 'Script not found: missing/x.sh'),
    ]);
  });

  it('does not report a name after a runner path holding a placeholder, and reports a later path', () => {
    expect(atLines('main.md', 59)).toEqual([
      violation('main.md', 59, 39, 'Script not found: missing/x.sh'),
    ]);
  });

  it('reports a missing name after a quoted runner', () => {
    expect(atLines('main.md', 62)).toEqual([
      violation('main.md', 62, 31, 'Script not found: check-dif'),
      violation('main.md', 62, 67, 'Script not found: check-dif'),
    ]);
  });

  it('does not report a name after a quoted runner whose directory the shell fills in', () => {
    expect(atLines('main.md', 63)).toEqual([]);
  });

  it('does not check the first argument after a quoted runner as a path', () => {
    expect(atLines('main.md', 64)).toEqual([]);
  });

  it('does not report a path whose extension is followed by a second suffix', () => {
    expect(atLines('main.md', 65)).toEqual([]);
    expect(atLines('main.md', 104)).toEqual([]);
  });

  it('reports a path that ends a sentence, with or without closing emphasis', () => {
    expect(atLines('main.md', 66)).toEqual([
      violation('main.md', 66, 5, 'Script not found: missing/x.sh'),
      violation('main.md', 66, 29, 'Script not found: missing/x.sh'),
    ]);
  });

  it('looks up a path after a directory change as if the directory had not changed', () => {
    expect(atLines('main.md', 67)).toEqual([
      violation('main.md', 67, 21, 'Script not found: e2e/session.mjs'),
    ]);
  });

  it('does not report an existing file or directory after a runner that is an operand', () => {
    expect(atLines('main.md', 68)).toEqual([]);
  });

  it('reports a missing script path after a runner that is an operand', () => {
    expect(atLines('main.md', 69)).toEqual([
      violation('main.md', 69, 26, 'Script not found: missing/x.sh'),
      violation('main.md', 69, 72, 'Script not found: missing/x.sh'),
    ]);
  });

  it('reports a missing name after node, an assignment, or an operator and the runner', () => {
    expect(atLines('main.md', 70)).toEqual([
      violation('main.md', 70, 25, 'Script not found: check-dif'),
      violation('main.md', 70, 62, 'Script not found: check-dif'),
      violation('main.md', 70, 124, 'Script not found: check-dif'),
    ]);
  });

  it('does not check the word after a runner that is an operand in plain text', () => {
    expect(atLines('main.md', 71)).toEqual([]);
  });

  it('does not report the path of a module import in a fence', () => {
    expect(atLines('main.md', 72, 83)).toEqual([]);
  });

  it('does not report the path of an import in a fence with no language or in a code span', () => {
    expect(atLines('main.md', 84, 87)).toEqual([]);
  });

  it('reports a quoted path in code that is not the path of an import', () => {
    expect(atLines('main.md', 88, 93)).toEqual([
      violation('main.md', 89, 7, 'Script not found: ./missing/x.mjs'),
      violation('main.md', 90, 17, 'Script not found: ./missing/x.mjs'),
      violation('main.md', 91, 33, 'Script not found: ./missing/x.sh'),
      violation('main.md', 92, 17, 'Script not found: ./missing/x.mjs'),
    ]);
  });

  it('skips 30,000 independent side-effect imports in a fence', () => {
    const imports = 'import "./missing/x.mjs";\n'.repeat(30_000);
    const text = '```js\n' + imports + '```';
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it('reports only the missing command after 30,000 quoted script paths', () => {
    const commands = 'node "./tools/build.mjs"\n'.repeat(30_000);
    const text = '```bash\n' + commands + 'node "./missing/x.mjs"\n```';
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 30_002, 7, 'Script not found: ./missing/x.mjs'),
    ]);
  });

  it('skips a multiline re-export but checks a later standalone from clause', () => {
    const text = [
      '```js',
      'export {',
      '  first, second',
      '} from',
      '  "./missing/exports.mjs";',
      'from "./missing/standalone.mjs"',
      '```',
    ].join('\n');
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 6, 7, 'Script not found: ./missing/standalone.mjs'),
    ]);
  });

  it('reports the path of an import passed to node on the command line', () => {
    expect(atLines('main.md', 94, 98)).toEqual([
      violation('main.md', 95, 18, 'Script not found: ./missing/x.mjs'),
      violation('main.md', 96, 45, 'Script not found: ./missing/x.mjs'),
      violation('main.md', 97, 23, 'Script not found: ./missing/x.mjs'),
    ]);
  });

  it('reports a missing require path passed to node --print', () => {
    const text = `\`node --print "require('./missing/x.mjs')"\``;
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 1, 25, 'Script not found: ./missing/x.mjs'),
    ]);
  });

  it('skips a module import after 100,000 node words without an evaluation flag', () => {
    const text = `\`${'node '.repeat(100_000)}require('./missing/x.mjs')\``;
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it('checks an assigned import after adjacent evaluation flags on a long line', () => {
    const text = `\`${'node '.repeat(100_000)}-p --eval "const x = require('./missing/x.mjs')"\``;
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 1, 500_032, 'Script not found: ./missing/x.mjs'),
    ]);
  });

  it('reports a missing require assigned inside a double-quoted Node evaluation', () => {
    expect(atLines('main.md', 111)).toEqual([
      violation('main.md', 111, 29, 'Script not found: ./missing/x.mjs'),
    ]);
  });

  it('ignores an import-shaped option value after the Node evaluation argument', () => {
    expect(atLines('main.md', 112)).toEqual([]);
  });

  it('reports an assigned dynamic import in an inline Node evaluation', () => {
    expect(atLines('main.md', 114)).toEqual([
      violation('main.md', 114, 29, 'Script not found: ./missing/y.mjs'),
    ]);
  });

  it('reports the path of an import written in plain text', () => {
    expect(atLines('main.md', 99)).toEqual([
      violation('main.md', 99, 24, 'Script not found: ./missing/x.mjs'),
    ]);
  });

  it('does not report a path that runs into a placeholder, in code or in plain text', () => {
    expect(atLines('main.md', 100)).toEqual([]);
  });

  it('does not report a path in code that runs into a brace or a glob character', () => {
    expect(atLines('main.md', 101)).toEqual([]);
  });

  it.each([
    ['an opening brace in prose', 'missing/x.sh{', 1],
    ['a closing brace in code', '`missing/x.sh}`', 2],
    ['a closing HTML tag', 'missing/x.sh</em>', 1],
  ])('reports only the missing path before %s', (_, text, column) => {
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 1, column, 'Script not found: missing/x.sh'),
    ]);
  });

  it('reports a path followed by emphasis, a question mark, or a line break in plain text', () => {
    expect(atLines('main.md', 102)).toEqual([
      violation('main.md', 102, 7, 'Script not found: missing/x.sh'),
      violation('main.md', 102, 40, 'Script not found: missing/x.sh'),
      violation('main.md', 102, 60, 'Script not found: missing/x.sh'),
    ]);
  });

  it('reports a path in code followed by a redirect or the end of a comment', () => {
    expect(atLines('main.md', 103)).toEqual([
      violation('main.md', 103, 7, 'Script not found: missing/x.sh'),
      violation('main.md', 103, 39, 'Script not found: missing/x.sh'),
      violation('main.md', 103, 78, 'Script not found: missing/x.sh'),
    ]);
  });

  it.each([
    ['one code span', '`' + '$dir"missing/x.sh" '.repeat(30_000) + '`'],
    ['separate code spans', '`$dir"missing/x.sh"` '.repeat(30_000)],
  ])('skips 30,000 independent quoted values in %s on one line', (_, text) => {
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it('checks a separate quoted path after joined values in prose', () => {
    const text = '$dir"missing/a.sh" $dir\'missing/b.sh\' "missing/c.sh"';
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 1, 40, 'Script not found: missing/c.sh'),
    ]);
  });

  it('restores the outer word only after the single-quoted part closes', () => {
    const text = `\`$dir' a "missing/x.sh" '"missing/y.sh" "missing/z.sh"\``;
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 1, 11, 'Script not found: missing/x.sh'),
      violation('main.md', 1, 42, 'Script not found: missing/z.sh'),
    ]);
  });

  it('reports a quoted path after a double quote held in single quotes', () => {
    expect(atLines('main.md', 105)).toEqual([
      violation('main.md', 105, 17, 'Script not found: missing/x.sh'),
      violation('main.md', 105, 57, 'Script not found: missing/x.sh'),
    ]);
  });

  it('reports a quoted path after an apostrophe in plain text', () => {
    expect(atLines('main.md', 106)).toEqual([
      violation('main.md', 106, 22, 'Script not found: missing/x.sh'),
      violation('main.md', 106, 61, 'Script not found: missing/x.sh'),
    ]);
  });

  it('reports a separate quoted path after a contraction and a quoted possessive in prose', () => {
    expect(atLines('main.md', 109)).toEqual([
      violation('main.md', 109, 33, 'Script not found: missing/x.sh'),
    ]);
  });

  it.each([
    ['an escaped double quote', String.raw`echo \" $dir;`],
    ['a backslash before a closing single quote', String.raw`echo '"\' $dir;`],
    ['an apostrophe in double quotes', `echo "it's $dir";`],
    ['a double-quoted parenthesis in a substitution', 'LOG=$(printf ")" x)'],
    ['a single-quoted parenthesis in a substitution', "LOG=$(printf ')' x)"],
    ['a quote that spans an LF continuation', 'echo "a \\\n $dir";'],
    ['a quote that spans a CRLF continuation', 'echo "a \\\r\n $dir";'],
  ])('reads the runner name and the quoted path alike after %s', (_, lead) => {
    const text = '```bash\n' + lead + ' scripts/run.mjs gone "missing/x.sh"\n```';
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations.map(({ message }) => message)).toEqual([
      'Script not found: gone',
      'Script not found: missing/x.sh',
    ]);
  });

  it.each([
    ['an escaped quote', String.raw`git add "$dir/a\"; b/""missing/x.sh"`],
    ['a single-quoted part', `git add '$dir/a; b/'"missing/x.sh"`],
    ['a substitution in double quotes', 'git add "$dir/$(printf ")"); b/""missing/x.sh"'],
    ['a continued line', 'git add "$dir/a \\\n b/""missing/x.sh"'],
  ])('keeps a joined path and an operand runner silent across %s', (_, command) => {
    const text = '```bash\n' + command + ' scripts/run.mjs gone\n```';
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it('ends an open quote at a line break written with a backslash in prose', () => {
    const text = 'Set "$dir \\\nor "missing/x.sh"';
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 2, 5, 'Script not found: missing/x.sh'),
    ]);
  });

  it.each([
    ['escaped quotes', String.raw`\" `],
    ['unclosed substitutions', '$('],
  ])('reports a quoted path after 100,000 %s on one line', (_, lead) => {
    const text = '`' + lead.repeat(100_000) + ' "missing/x.sh"`';
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 1, lead.length * 100_000 + 4, 'Script not found: missing/x.sh'),
    ]);
  });

  it('does not report a path joined to a quoted directory that holds a space', () => {
    expect(atLines('main.md', 107)).toEqual([]);
  });

  it.each([
    ['double quotes', '`node "docs/my tools/release.mjs"`'],
    ['single quotes', "`node 'docs/my tools/release.mjs'`"],
    ['an escaped space', '`node docs/my\\ tools/release.mjs`'],
    ['quotes inside a quoted command', `\`bash -c "node 'docs/my tools/release.mjs'"\``],
    ['quotes around its last part', '`node docs/"my tools/release.mjs"`'],
    ['an operand of another command', '`cp "docs/my tools/release.mjs" .`'],
    ['no slash before the space', '`cd docs && cp "my docs/release.mjs" .`'],
    ['a JSON value', '`{"file":"docs/my tools/release.mjs"}`'],
    ['plain text', 'Read "docs/my tools/release.mjs" first.'],
  ])('passes an existing script whose path holds a space in %s', (_, text) => {
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it.each([
    ['in double quotes', '`node "docs/my tools/gone.mjs"`', 8, 'docs/my tools/gone.mjs'],
    ['in single quotes', "`node 'docs/my tools/gone.mjs'`", 8, 'docs/my tools/gone.mjs'],
    ['with an escaped space', '`bash my\\ dir/x.sh`', 7, 'my dir/x.sh'],
    ['with an escaped apostrophe', "`bash bob\\'s\\ dir/x.sh`", 7, "bob's dir/x.sh"],
    ['with an apostrophe in its quotes', `\`bash "bob's dir/x.sh"\``, 8, "bob's dir/x.sh"],
    ['quoted from its second part', '`node docs/"my tools/gone.mjs"`', 7, 'docs/my tools/gone.mjs'],
    ['given to another command', '`cp "docs/my tools/gone.mjs" .`', 6, 'docs/my tools/gone.mjs'],
    ['in plain text', 'Read "docs/my tools/gone.mjs" first.', 7, 'docs/my tools/gone.mjs'],
    ['in an import that Node evaluates', `\`node -e "import('./my dir/x.mjs')"\``, 19, './my dir/x.mjs'],
    ['whose tail exists, after node', '`node "docs/my tools/build.mjs"`', 8, 'docs/my tools/build.mjs'],
    ['whose tail exists, after node and a flag', '`node --no-warnings "my tools/build.mjs"`', 22, 'my tools/build.mjs'],
    ['whose tail exists, with an escaped space', '`cp my\\ tools/build.mjs .`', 5, 'my tools/build.mjs'],
  ])('reports the whole missing path that holds a space %s', (_, text, column, missing) => {
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 1, column, `Script not found: ${missing}`),
    ]);
  });

  it.each([
    ['a variable in the same quotes', '`bash "$dir/my files/x.sh"`'],
    ['a variable in the same quotes of an operand', '`cp "$dir/my files/x.sh" .`'],
    ['a substitution that holds a space', '`cp "$(git rev-parse --show-toplevel)/my files/x.sh" .`'],
    ['a joined variable', '`bash "$janissary"/"my files/x.sh"`'],
    ['a joined variable and an escaped space', '`bash "$janissary"/my\\ files/x.sh`'],
    ['a variable and an escaped space', '`bash $dir/my\\ files/x.sh`'],
    ['an option joined with an equals sign', '`tool --log="my logs/x.sh"`'],
    ['an option joined with an equals sign in plain text', 'Pass --log="my logs/x.sh" to it.'],
    ['a leading slash', '`bash "/opt/my tools/x.sh"`'],
    ['a placeholder before the space', '`bash "<dir>/my tools/x.sh"`'],
    ['the position of a runner name', '`./scripts/run.mjs "my dir/x.sh"`'],
    ['the position of a runner name in plain text', 'Use ./scripts/run.mjs my\\ dir/x.sh here.'],
    ['a module import', "`import x from './my dir/x.mjs'`"],
  ])('does not report a path that holds a space and has %s', (_, text) => {
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it.each([
    ['a command string', '`bash -c "node missing/x.sh"`', 16],
    ['a command string that starts with a path', '`bash -lc "./bin/tool missing/x.sh"`', 23],
    ['a command string that starts with a variable', '`eval "$dir/tool missing/x.sh"`', 18],
    ['a command given to another command', '`ssh host "node $flags missing/x.sh"`', 24],
    ['a command after an operator in quotes', '`ssh host "cd a/b; node missing/x.sh"`', 25],
    ['quotes that go on after the path', '`ssh host "a/tool missing/x.sh --all"`', 19],
    ['quotes that start with a script', '`ssh host "tools/build.mjs missing/x.sh"`', 28],
    ['a JSON command', '`{"run":"node missing/x.sh"}`', 15],
    ['a quoted sentence in plain text', 'It says "run missing/x.sh" there.', 14],
  ])('reports only the last word of %s', (_, text, column) => {
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 1, column, 'Script not found: missing/x.sh'),
    ]);
  });

  it('passes a quoted command that starts with a path and runs an existing script', () => {
    const text = '`ssh host "./bin/tool tools/build.mjs"`';
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it.each([
    ['in quotes of its own', '"docs/my tools/release.mjs" '],
    ['with an escaped space', String.raw`docs/my\ tools/release.mjs `],
    ['inside one open quote', `'docs/my tools/release.mjs' `, `bash -c "`],
  ])('reports only the missing path after 30,000 paths that hold a space %s on one line', (_, path, lead = '') => {
    const text = '`' + lead + path.repeat(30_000) + "'my dir/gone.sh'`";
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 1, lead.length + path.length * 30_000 + 6, 'Script not found: dir/gone.sh'),
    ]);
  });

  it('reports a quoted path in a span after one that leaves a quote open', () => {
    expect(atLines('main.md', 108)).toEqual([
      violation('main.md', 108, 40, 'Script not found: missing/x.mjs'),
    ]);
  });

  it('resolves an existing runner and name immediately after &&', () => {
    expect(atLines('main.md', 116)).toEqual([]);
  });

  it('reports only the missing runner name after adjacent & and && operators', () => {
    expect(atLines('main.md', 117, 118)).toEqual([
      violation('main.md', 117, 22, 'Script not found: gone'),
      violation('main.md', 118, 23, 'Script not found: gone'),
    ]);
  });

  it('reports both missing paths joined by && in order', () => {
    expect(atLines('main.md', 119)).toEqual([
      violation('main.md', 119, 1, 'Script not found: scripts/a.sh'),
      violation('main.md', 119, 15, 'Script not found: scripts/b.sh'),
    ]);
  });

  it('checks a quoted path separated from an assignment by && alone', () => {
    expect(atLines('main.md', 120)).toEqual([
      violation('main.md', 120, 9, 'Script not found: missing/x.sh'),
    ]);
  });

  it.each([
    ['existing scripts', 'Run `./scripts/run.mjs check-diff`, `./scripts/run.mjs pr-commit`, and `scripts/check-diff.mjs`.'],
    ['a runner in prose', 'Use ./scripts/run.mjs whenever you can.'],
    ['nonliteral references', 'See `scripts/<name>.mjs`, `$root/scripts/x.mjs`, `~/x.sh`, `--log=logs/x.sh`, `origin/master:scripts/x.mjs`, `x.mjs`, and `./scripts/run.mjs <name>`.'],
    ['a missing quoted runner argument', '`./scripts/run.mjs "missing/x.sh"`'],
    ['a bracket glob in code', '`bash scripts/gone.sh[12]`'],
    ['a sample import in a separate span', `\`node -e "0"\` followed by \`import './missing/x.mjs'\``],
    ['a sample import on the line after a Node evaluation', '```bash\nnode -e "0"\nimport \'./missing/x.mjs\'\n```'],
    ['an import on a later line of the code passed to node -e', '```bash\nnode -e "\nimport(\'./missing/x.mjs\')"\n```'],
    ['an import evaluated by a command other than Node', `\`deno --eval "import('./missing/x.mjs')"\``],
  ])('exits 0 with the rule enabled for %s', (_, text) => {
    const { code, out, err } = run(['--file', 'main.md', '--rule', 'missing-script-reference'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it.each([
    ['a repeated ending', '`scripts/setup.sh.sh`', 2, 'scripts/setup.sh.sh'],
    ['a repeated ending after another', '`tools/x.sh.mjs.sh`', 2, 'tools/x.sh.mjs.sh'],
    ['two default endings', '`a/x.sh.mjs`', 2, 'a/x.sh.mjs'],
    ['a bracket in prose', 'scripts/gone.sh[12]', 1, 'scripts/gone.sh'],
    ['an unclosed bracket in code', '`bash scripts/gone.sh[12`', 7, 'scripts/gone.sh'],
    ['a nested substitution', `\`LOG=$(basename "$(pwd)") ./scripts/run.mjs check-dif\``, 45, 'check-dif'],
    ['an attached eval value', `\`node --eval="import('./missing/x.mjs')"\``, 23, './missing/x.mjs'],
    ['an attached print value with an assignment', `\`node --print="const x = require('./missing/x.mjs')"\``, 35, './missing/x.mjs'],
  ])('reports the full missing reference for %s', (_, text, column, missing) => {
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 1, column, `Script not found: ${missing}`),
    ]);
  });

  it.each([
    ['an input and an output redirect', '`bash missing/x.sh<in.txt >out.log`', 7],
    ['a redirect that names a file descriptor', '`bash missing/x.sh<in.txt 2>err.log`', 7],
    ['a redirect of both streams', '`bash missing/x.sh<in.txt &>out.log`', 7],
    ['a spaced input redirect', '`bash missing/x.sh< in.txt>out.log`', 7],
    ['an input redirect and a later code span', '`bash missing/x.sh<in.txt` and `sort a>b`', 7],
  ])('reports the missing path before %s', (_, text, column) => {
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([violation('main.md', 1, column, 'Script not found: missing/x.sh')]);
  });

  it.each([
    ['a space', '`bash missing/x.sh.<your env>`'],
    ['a choice', '`bash missing/x.sh.<dev|prod>`'],
    ['a number at its end', '`bash missing/x.sh.<step 2>`'],
  ])('does not report a path that runs into a placeholder holding %s', (_, text) => {
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it.each([
    ['in a quoted option value', '`tool --log="out/a&missing/x.sh"`'],
    ['in a quoted option value that holds a space', '`tool --log="my out/a&missing/x.sh"`'],
    ['in a single-quoted option value', "`tool --log='out/a&missing/x.sh'`"],
    ['in a web address in code', '`curl https://example.org/a?b=1&missing/x.sh`'],
    ['in a web address in plain text', 'See https://example.org/a?b=1&missing/x.sh here.'],
  ])('does not report the text after an ampersand %s', (_, text) => {
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it.each([
    ['in a double-quoted path', '`bash "missing/a&b/x.sh"`', 8, 'missing/a&b/x.sh'],
    ['in a single-quoted path', "`cp 'missing/a&b/x.sh' .`", 6, 'missing/a&b/x.sh'],
    ['in a quoted path in plain text', 'Run "missing/a&b/x.sh" now.', 6, 'missing/a&b/x.sh'],
    ['in a JSON value', '`{"file":"missing/a&b/x.sh"}`', 11, 'missing/a&b/x.sh'],
    ['after a backslash in code', String.raw`${'`'}bash missing/a\&b/x.sh${'`'}`, 7, 'missing/a&b/x.sh'],
    ['in a command string', '`bash -c "true&missing/x.sh"`', 16, 'missing/x.sh'],
    ['in a quoted command that holds a space', '`ssh host "sleep 1&missing/x.sh"`', 20, 'missing/x.sh'],
    ['in a quoted path in a command string', `\`bash -c "node 'missing/a&b/x.sh'"\``, 17, 'missing/a&b/x.sh'],
    ['twice after a web address', '`curl https://example.org/a&&missing/x.sh`', 30, 'missing/x.sh'],
  ])('reports the whole word that an ampersand is part of, or the command after it, %s', (_, text, column, missing) => {
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([violation('main.md', 1, column, `Script not found: ${missing}`)]);
  });

  it.each([
    ['a single-quoted option value', `\`node -e "0" -- --log='require("./missing/x.mjs")'\``],
    ['a double-quoted option value', `\`node -e "0" -- --log="require('./missing/x.mjs')"\``],
    ['a single-quoted option value holding an assignment', `\`node -e "0" --log='x = require("./missing/x.mjs")'\``],
  ])('does not report an import in %s after the evaluated code', (_, text) => {
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it.each([
    ['after a flag', `\`node --eval 'const x = require("./missing/x.mjs")'\``, 34],
    ['attached to a flag', `\`node --eval='const x = require("./missing/x.mjs")'\``, 34],
  ])('reports an import assigned in single-quoted code %s', (_, text, column) => {
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([violation('main.md', 1, column, 'Script not found: ./missing/x.mjs')]);
  });

  it.each([
    ['a path', '`bash scripts/[ab]tool/gone.sh`'],
    ['a quoted path', '`bash scripts/[ab]"tool/gone.sh"`'],
    ['the directory of a runner', '`[ab]tool/scripts/run.mjs check-dif`'],
  ])('does not report %s joined to a bracket glob before it in code', (_, text) => {
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it.each([
    ['a test command', '`[ -f missing/x.sh ]`', 7, 'missing/x.sh'],
    ['a bracket that holds a space', '`echo [1 2]missing/x.sh`', 12, 'missing/x.sh'],
    ['a bracket that holds nothing', '`echo []missing/x.sh`', 9, 'missing/x.sh'],
    ['a bracket in plain text', 'See [ab]missing/x.sh here.', 9, 'missing/x.sh'],
    ['a bracket with a space after the path', '`bash scripts/gone.sh[1 2]`', 7, 'scripts/gone.sh'],
  ])('reports a missing path beside %s', (_, text, column, missing) => {
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([violation('main.md', 1, column, `Script not found: ${missing}`)]);
  });

  it('does not report a quoted option value joined with an equals sign in plain text', () => {
    const text = 'Pass --log="missing/x.sh" to it.';
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it.each([
    ['a colon', 'check-diff:fast'],
    ['an escaped space', String.raw`my\ dir/x.sh`, 'my dir/x.sh'],
    ['a comma before a path', 'check-diff,e2e/gone.mjs'],
  ])('reports a missing runner name that holds %s once and whole', (_, written, name = written) => {
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => `\`./scripts/run.mjs ${written}\``);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([violation('main.md', 1, 20, `Script not found: ${name}`)]);
  });

  describe('beside a path that git refuses to check', () => {
    let dir: string;

    beforeEach(() => {
      dir = mkdtempSync(path.join(tmpdir(), 'agent-lint-refused-path-'));
      execFileSync('git', ['init', '--quiet'], { cwd: dir });
      mkdirSync(path.join(dir, 'real'));
      symlinkSync('real', path.join(dir, 'linked'));
      writeFileSync(path.join(dir, '.gitignore'), 'temp/*\n!temp/kept.mjs\n');
      writeFileSync(
        path.join(dir, 'agent-lint.config.json'),
        JSON.stringify({ files: ['main.md'], rules: { 'missing-script-reference': { severity: 'error' } } }),
      );
    });

    afterEach(() => {
      rmSync(dir, { recursive: true, force: true });
    });

    function messages(text: string) {
      writeFileSync(path.join(dir, 'main.md'), text);
      const { violations, err } = run([], dir);
      expect(err).toEqual([]);
      return violations.map(({ message }) => message);
    }

    it('skips ignored paths before and after paths beneath a symbolic link', () => {
      const text = '`temp/a.mjs` `linked/gone.sh` `linked/sub/gone.sh` `temp/viewer.mjs` `temp/kept.mjs`';
      expect(messages(text)).toEqual([
        'Script not found: linked/gone.sh',
        'Script not found: linked/sub/gone.sh',
        'Script not found: temp/kept.mjs',
      ]);
    });

    it('skips an ignored path after a path in a submodule', () => {
      const commit = '1'.repeat(40);
      execFileSync('git', ['update-index', '--add', '--cacheinfo', `160000,${commit},module`], { cwd: dir });
      expect(messages('`module/gone.sh` `temp/viewer.mjs`')).toEqual(['Script not found: module/gone.sh']);
    });
  });

  it.each([
    ['a backtick fence', '> ```bash\n> ./scripts/run.mjs check-dif\n> ```', 2, 21],
    ['a tilde fence', '> ~~~bash\n> ./scripts/run.mjs check-dif\n> ~~~', 2, 21],
    ['a fence quoted twice', '> > ```bash\n> > ./scripts/run.mjs check-dif\n> > ```', 2, 23],
    ['a fence whose markers have no space', '>```bash\n>./scripts/run.mjs check-dif\n>```', 2, 20],
    ['a continued line', '> ```bash\n> ./scripts/run.mjs \\\n>   check-dif\n> ```', 3, 5],
  ])('reports a missing runner name in a blockquote in %s', (_, text, line, column) => {
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([violation('main.md', line, column, 'Script not found: check-dif')]);
  });

  it.each([
    ['an existing runner name shaped like a path', '> ```bash\n> ./scripts/run.mjs e2e/session.mjs\n> ```'],
    ['a side-effect import', "> ```js\n> import './setup.mjs';\n> ```"],
    ['an import of several lines', "> ```js\n> import {\n>   first,\n> } from './names.mjs';\n> ```"],
    ['a runner name in plain text after the quote ends its fence', '> ~~~bash\n> node tools/build.mjs\n\nUse ./scripts/run.mjs check-dif here.'],
    ['a line that starts with a redirect in a fence that is not quoted', '```bash\n> ./scripts/run.mjs check-dif\n```'],
  ])('does not report %s', (_, text) => {
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it.each([
    ['imports on one line', "import('./missing/x.mjs') "],
    ['imports joined to a shell value on one line', "x=import('./missing/x.mjs') "],
  ])('skips 30,000 %s', (_, statement) => {
    const text = '```js\n' + statement.repeat(30_000) + '\n```';
    const { code, out, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect({ code, out, err }).toEqual({ code: 0, out: [], err: [] });
  });

  it('checks 30,000 evaluated imports on one line and reports only the missing one', () => {
    const existing = `node -e "x = import('./tools/build.mjs')" `;
    const text = '`' + existing.repeat(30_000) + `node -e "x = import('./missing/x.mjs')"\``;
    const { code, violations, err } = run(['--file', 'main.md'], fixtureDir, () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('main.md', 1, existing.length * 30_000 + 23, 'Script not found: ./missing/x.mjs'),
    ]);
  });

  it('reports an installation-only case mismatch without a hint', () => {
    vi.stubEnv('janissary', fixtureDir);
    const text = '`$janissary/tools/Build.mjs`';
    const { code, violations, err } = run(['--file', 'page.md', '--rule', 'missing-script-reference'], path.join(fixtureDir, 'sub'), () => text);
    expect(code).toBe(1);
    expect(err).toEqual([]);
    expect(violations).toEqual([
      violation('page.md', 1, 2, 'Script not found: $janissary/tools/Build.mjs'),
    ]);
  });

  it('checks .mjs and .sh paths by default', () => {
    expect(run(['--file', 'extensions.md']).violations).toEqual([
      violation('extensions.md', 1, 18, 'Script not found: missing/b.mjs'),
      violation('extensions.md', 1, 35, 'Script not found: missing/c.sh'),
      violation('extensions.md', 2, 20, 'Script not found: check-dif'),
    ]);
  });

  it('checks only the configured extensions and still checks runner names', () => {
    expect(run(['--config', 'typescript.json']).violations).toEqual([
      violation('extensions.md', 1, 2, 'Script not found: missing/a.ts'),
      violation('extensions.md', 2, 20, 'Script not found: check-dif'),
    ]);
  });

  it('checks a configured extension that begins with another configured one', () => {
    expect(run(['--config', 'templates.json']).violations).toEqual([
      violation('extensions.md', 1, 35, 'Script not found: missing/c.sh'),
      violation('extensions.md', 2, 20, 'Script not found: check-dif'),
      violation('extensions.md', 3, 2, 'Script not found: config/setup.sh.template'),
    ]);
  });

  it.each([
    ['an empty list', []],
    ['a value that is not a list', '.mjs'],
    ['an entry without a leading dot', ['.mjs', 'sh']],
    ['an entry that is not a string', ['.mjs', 1]],
    ['an entry that is only a dot', ['.mjs', '.']],
    ['an entry with a space in it', ['.mjs ']],
    ['an entry that ends in a dot', ['.sh.']],
  ])('is a config error when extensions is or holds %s', (_, extensions) => {
    expect(runWithRuleSetting({ extensions })).toEqual(
      configError('extensions must be a non-empty list of file extensions such as ".mjs" or ".d.ts"'),
    );
  });

  it.each([
    ['.d.ts', 'missing/a.d.ts'],
    ['.ps1', 'missing/a.ps1'],
    ['.R', 'missing/a.R'],
    ['.my_ext', 'missing/a.my_ext'],
    ['.x-y', 'missing/a.x-y'],
  ])('reports only the full missing path with the configured %s extension', (extension, missingPath) => {
    const text = `\`missing/a.mjs\`\n\`${missingPath}\`\n`;
    const finding = violation('main.md', 2, 2, `Script not found: ${missingPath}`);
    expect(runWithRuleSetting({ extensions: [extension] }, text)).toEqual({
      code: 1,
      out: [`${JSON.stringify(finding)}\n`],
      err: [],
    });
  });

  it('does not report a list of configured extensions that ends in one with two parts', () => {
    const finding = violation('main.md', 2, 1, 'Script not found: missing/a.d.ts');
    expect(runWithRuleSetting({ extensions: ['.ts', '.d.ts'] }, 'The .ts/.d.ts files\nmissing/a.d.ts\n')).toEqual({
      code: 1,
      out: [`${JSON.stringify(finding)}\n`],
      err: [],
    });
  });

  it('is a config error for an unknown option', () => {
    expect(runWithRuleSetting({ extension: ['.mjs'] })).toEqual(
      configError('unknown option "extension"'),
    );
  });
});
