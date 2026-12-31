import { describe, expect, it } from 'vitest';
import { selectChecks } from './diff-checks.mjs';

const FILES = ['src/a.ts', 'web/src/b.tsx', 'help/commands.md'];
const displays = (checks) => Object.fromEntries(checks.map((check) => [check.name, check.display]));
const argSets = (checks) => Object.fromEntries(checks.map((check) => [check.name, check.args]));

describe('selectChecks', () => {
  it("runs today's commands without a base", () => {
    expect(displays(selectChecks(FILES))).toEqual({
      lint: '$janissary/scripts/run.mjs lint-files',
      tsc: 'npm run typecheck:diff',
      'test:server': 'npm run test:diff:server',
      'test:web': 'npm run test:diff:web',
      'test:help': 'npm run test:server -- src/commands.test.ts',
    });
  });

  it('scopes lint and both test checks to the base', () => {
    expect(displays(selectChecks(FILES, 'origin/master'))).toEqual({
      lint: '$janissary/scripts/run.mjs lint-files --base origin/master',
      tsc: 'npm run typecheck:diff',
      'test:server': 'npm run test:server -- --changed origin/master',
      'test:web': 'npm run test:client -- --changed origin/master',
      'test:help': 'npm run test:server -- src/commands.test.ts',
    });
  });

  it('hands lint-files the base as arguments', () => {
    const lint = selectChecks(['scripts/x.mjs'], 'origin/master').find((check) => check.name === 'lint');
    expect(lint.args.slice(1)).toEqual(['--base', 'origin/master']);
  });

  it('selects no checks for files no check covers', () => {
    expect(selectChecks(['product/plans/ready/x.md'], 'origin/master')).toEqual([]);
    expect(selectChecks(['ai/tasks/example.md'])).toEqual([]);
  });

  it('lints only changed files covered by the agent configuration', () => {
    const config = { files: ['ai/**/*.md', 'AGENTS.md'], ignores: ['ai/ignored.md'] };
    const changed = ['ai/tasks/example.md', 'ai/ignored.md', 'AGENTS.md', 'notes.md', 'ai/sample.json'];
    expect(selectChecks(changed, 'origin/master', true, config)).toEqual([{
      name: 'agent-lint',
      executable: 'npm',
      args: ['run', 'lint:agents', '--', '--file', 'ai/tasks/example.md', '--file', 'AGENTS.md'],
      display: 'npm run lint:agents -- --file ai/tasks/example.md --file AGENTS.md',
    }]);
  });

  it('skips agent lint when only ignored files change', () => {
    const config = { files: ['ai/**/*.md'], ignores: ['ai/templates/**'] };
    expect(selectChecks(['ai/templates/example.md'], undefined, false, config)).toEqual([]);
  });

  it('keeps a filename with spaces and brackets as one literal target', () => {
    const config = { files: ['ai/**/*.md'] };
    const [check] = selectChecks(['ai/[draft] notes.md'], undefined, false, config);
    expect(check.args).toEqual(['run', 'lint:agents', '--', '--file', 'ai/[[]draft] notes.md']);
    expect(check.display).toBe("npm run lint:agents -- --file 'ai/[[]draft] notes.md'");
  });

  it('selects lint and the server tests for a script inside a task module', () => {
    expect(displays(selectChecks(['ai/tasks/documentation/demo/run.mjs']))).toEqual({
      lint: '$janissary/scripts/run.mjs lint-files',
      'test:server': 'npm run test:diff:server',
    });
  });

  it("selects the server tests for the documentation site's own code, but not for its pages", () => {
    const serverTests = {
      'test:server': 'npm run test:diff:server',
      'test:docs': 'npm run test:server -- scripts/docs-landing-page.test.mjs',
    };
    const lint = '$janissary/scripts/run.mjs lint-files';

    expect(displays(selectChecks(['documentation/.vitepress/theme/DocVideo.vue']))).toEqual(serverTests);
    expect(displays(selectChecks(['documentation/.vitepress/config.mts']))).toEqual(serverTests);
    expect(displays(selectChecks(['documentation/.vitepress/theme/index.ts']))).toEqual({ lint, ...serverTests });
    expect(selectChecks(['documentation/index.md'])).toEqual([]);
  });

  it.each([
    'documentation/.vitepress/config.mts',
    'documentation/.vitepress/theme/index.ts',
  ])('names the test that reads %s as text, which --changed would miss', (file) => {
    const landingPageTest = (base, quiet) => (
      selectChecks([file], base, quiet).find((check) => check.name === 'test:docs')
    );
    const args = ['run', 'test:server', '--', 'scripts/docs-landing-page.test.mjs'];

    expect(landingPageTest('origin/master', false)).toMatchObject({
      display: 'npm run test:server -- scripts/docs-landing-page.test.mjs', args,
    });
    expect(landingPageTest(undefined, true).args).toEqual([...args, '--reporter=minimal']);
  });

  it('keeps the original arguments in verbose mode', () => {
    expect(argSets(selectChecks(FILES))).toEqual({
      lint: [expect.stringContaining('lint-files.mjs')],
      tsc: ['run', 'typecheck:diff'],
      'test:server': ['run', 'test:diff:server'],
      'test:web': ['run', 'test:diff:web'],
      'test:help': ['run', 'test:server', '--', 'src/commands.test.ts'],
    });
    expect(argSets(selectChecks(FILES, 'origin/master'))).toEqual({
      lint: [expect.stringContaining('lint-files.mjs'), '--base', 'origin/master'],
      tsc: ['run', 'typecheck:diff'],
      'test:server': ['run', 'test:server', '--', '--changed', 'origin/master'],
      'test:web': ['run', 'test:client', '--', '--changed', 'origin/master'],
      'test:help': ['run', 'test:server', '--', 'src/commands.test.ts'],
    });
  });
});

describe('selectChecks quiet mode', () => {
  it('keeps every display unchanged', () => {
    expect(displays(selectChecks(FILES, undefined, true))).toEqual(displays(selectChecks(FILES)));
    expect(displays(selectChecks(FILES, 'origin/master', true))).toEqual(displays(selectChecks(FILES, 'origin/master')));
  });

  it('adds --quiet to direct and base-scoped lint', () => {
    const direct = selectChecks(['scripts/x.mjs'], undefined, true).find((check) => check.name === 'lint');
    const scoped = selectChecks(['scripts/x.mjs'], 'origin/master', true).find((check) => check.name === 'lint');
    expect(direct.args.at(-1)).toBe('--quiet');
    expect(scoped.args.slice(1)).toEqual(['--base', 'origin/master', '--quiet']);
  });

  it('appends the minimal reporter after server, web and help test arguments', () => {
    const direct = argSets(selectChecks(FILES, undefined, true));
    expect(direct['test:server']).toEqual(['run', 'test:diff:server', '--', '--reporter=minimal']);
    expect(direct['test:web']).toEqual(['run', 'test:diff:web', '--', '--reporter=minimal']);
    expect(direct['test:help']).toEqual(['run', 'test:server', '--', 'src/commands.test.ts', '--reporter=minimal']);

    const scoped = argSets(selectChecks(FILES, 'origin/master', true));
    expect(scoped['test:server']).toEqual(['run', 'test:server', '--', '--changed', 'origin/master', '--reporter=minimal']);
    expect(scoped['test:web']).toEqual(['run', 'test:client', '--', '--changed', 'origin/master', '--reporter=minimal']);
    expect(scoped['test:help']).toEqual(['run', 'test:server', '--', 'src/commands.test.ts', '--reporter=minimal']);
  });

  it('leaves the typecheck arguments alone', () => {
    const checks = selectChecks(FILES, undefined, true);
    expect(checks.find((check) => check.name === 'tsc').args).toEqual(['run', 'typecheck:diff']);
  });
});
