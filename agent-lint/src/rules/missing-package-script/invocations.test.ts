import { describe, expect, it } from 'vitest';
import { npmInvocations } from './invocations.js';

describe('npmInvocations', () => {
  it('yields the name at its offset for run and run-script', () => {
    expect(npmInvocations('npm run build')).toEqual([{ name: 'build', offset: 8, prefix: undefined }]);
    expect(npmInvocations('npm run-script build')).toEqual([{ name: 'build', offset: 15, prefix: undefined }]);
  });

  it('yields two occurrences on one line in text order with their own offsets', () => {
    expect(npmInvocations('npm run build npm run build')).toEqual([
      { name: 'build', offset: 8, prefix: undefined },
      { name: 'build', offset: 22, prefix: undefined },
    ]);
  });

  it('ignores arguments after the name and still finds a later invocation', () => {
    expect(npmInvocations('npm run build -- --quiet')).toEqual([{ name: 'build', offset: 8, prefix: undefined }]);
    expect(npmInvocations('npm run build -- --quiet npm run lint')).toEqual([
      { name: 'build', offset: 8, prefix: undefined },
      { name: 'lint', offset: 33, prefix: undefined },
    ]);
  });

  it('strips exactly one trailing colon from the name', () => {
    expect(npmInvocations('npm run build:')).toEqual([{ name: 'build', offset: 8, prefix: undefined }]);
    expect(npmInvocations('npm run build::')).toEqual([{ name: 'build:', offset: 8, prefix: undefined }]);
    expect(npmInvocations('npm run check:diff')).toEqual([{ name: 'check:diff', offset: 8, prefix: undefined }]);
    expect(npmInvocations('npm run :')).toEqual([]);
    expect(npmInvocations('npm run ::')).toEqual([{ name: ':', offset: 8, prefix: undefined }]);
  });

  it('ends the name at following punctuation', () => {
    expect(npmInvocations('npm run build.')).toEqual([{ name: 'build', offset: 8, prefix: undefined }]);
    expect(npmInvocations('npm run build,')).toEqual([{ name: 'build', offset: 8, prefix: undefined }]);
    expect(npmInvocations('(npm run build)')).toEqual([{ name: 'build', offset: 9, prefix: undefined }]);
  });

  it('matches runs of spaces and tabs in each separator position', () => {
    expect(npmInvocations('npm   run   build')).toEqual([{ name: 'build', offset: 12, prefix: undefined }]);
    expect(npmInvocations('npm\trun build')).toEqual([{ name: 'build', offset: 8, prefix: undefined }]);
    expect(npmInvocations('npm run\tbuild')).toEqual([{ name: 'build', offset: 8, prefix: undefined }]);
    expect(npmInvocations('npm\trun\tbuild')).toEqual([{ name: 'build', offset: 8, prefix: undefined }]);
  });

  it('does not match an invocation split across a line break', () => {
    expect(npmInvocations('npm\nrun build')).toEqual([]);
    expect(npmInvocations('npm run\nbuild')).toEqual([]);
    expect(npmInvocations('npm run\r\nbuild')).toEqual([]);
  });

  it('does not match a longer word or path containing npm', () => {
    expect(npmInvocations('xnpm run missing')).toEqual([]);
    expect(npmInvocations('npmrc run missing')).toEqual([]);
    expect(npmInvocations('/usr/bin/npm run missing')).toEqual([]);
  });

  it('does not match case or exactness variants', () => {
    expect(npmInvocations('NPM run build')).toEqual([]);
    expect(npmInvocations('npm RUN build')).toEqual([]);
    expect(npmInvocations('npm runx build')).toEqual([]);
    expect(npmInvocations('npm runner build')).toEqual([]);
  });

  it('yields nothing for a bare run at the end of a line or text', () => {
    expect(npmInvocations('npm run')).toEqual([]);
    expect(npmInvocations('npm run-script')).toEqual([]);
    expect(npmInvocations('npm run   ')).toEqual([]);
    expect(npmInvocations('npm run-script  \n')).toEqual([]);
    expect(npmInvocations('npm run \ntext')).toEqual([]);
  });

  it('yields nothing for placeholder and flag-like name tokens', () => {
    expect(npmInvocations('npm run <name>')).toEqual([]);
    expect(npmInvocations('npm run {name}')).toEqual([]);
    expect(npmInvocations('npm run $NAME')).toEqual([]);
    expect(npmInvocations('npm run *')).toEqual([]);
    expect(npmInvocations('npm run --silent missing')).toEqual([]);
  });

  it('still finds a real invocation after a placeholder on the same line', () => {
    expect(npmInvocations('npm run <name> npm run build')).toEqual([
      { name: 'build', offset: 23, prefix: undefined },
    ]);
  });

  it('yields a name inside a fence and an inline code span', () => {
    expect(npmInvocations('```\nnpm run build\n```')).toEqual([{ name: 'build', offset: 12, prefix: undefined }]);
    expect(npmInvocations('see `npm run build` now')).toEqual([{ name: 'build', offset: 13, prefix: undefined }]);
  });

  it('returns an empty array for empty text and text with no invocation', () => {
    expect(npmInvocations('')).toEqual([]);
    expect(npmInvocations('hello world')).toEqual([]);
  });

  it('yields missing for recognised silent flags before run and run-script', () => {
    expect(npmInvocations('npm --silent run missing')).toEqual([{ name: 'missing', offset: 17, prefix: undefined }]);
    expect(npmInvocations('npm -s run missing')).toEqual([{ name: 'missing', offset: 11, prefix: undefined }]);
    expect(npmInvocations('npm --silent run-script missing')).toEqual([{ name: 'missing', offset: 24, prefix: undefined }]);
    expect(npmInvocations('npm --silent run missing -- --quiet')).toEqual([{ name: 'missing', offset: 17, prefix: undefined }]);
    expect(npmInvocations('npm --silent -s --silent run missing')).toEqual([{ name: 'missing', offset: 29, prefix: undefined }]);
  });

  it('captures the prefix in both spellings with silent flags interleaved and last value winning', () => {
    expect(npmInvocations('npm --prefix agent-lint run missing')).toEqual([{ name: 'missing', offset: 28, prefix: 'agent-lint' }]);
    expect(npmInvocations('npm --prefix=agent-lint run missing')).toEqual([{ name: 'missing', offset: 28, prefix: 'agent-lint' }]);
    expect(npmInvocations('npm --prefix agent-lint --silent run missing')).toEqual([{ name: 'missing', offset: 37, prefix: 'agent-lint' }]);
    expect(npmInvocations('npm --silent --prefix=agent-lint run missing')).toEqual([{ name: 'missing', offset: 37, prefix: 'agent-lint' }]);
    expect(npmInvocations('npm --prefix=agent-lint --silent run missing')).toEqual([{ name: 'missing', offset: 37, prefix: 'agent-lint' }]);
    expect(npmInvocations('npm --prefix first --prefix=second run missing')).toEqual([{ name: 'missing', offset: 39, prefix: 'second' }]);
    expect(npmInvocations('npm --prefix=agent-lint run-script missing')).toEqual([{ name: 'missing', offset: 35, prefix: 'agent-lint' }]);
  });

  it('yields nothing for bare or empty prefix and for flagged forms split across a line break', () => {
    expect(npmInvocations('npm --prefix\nagent-lint run missing')).toEqual([]);
    expect(npmInvocations('npm --prefix')).toEqual([]);
    expect(npmInvocations('npm --prefix= run missing')).toEqual([]);
    expect(npmInvocations('npm --prefix run missing')).toEqual([]);
    expect(npmInvocations('npm\n--silent run missing')).toEqual([]);
    expect(npmInvocations('npm --silent\nrun missing')).toEqual([]);
    expect(npmInvocations('npm --prefix agent-lint\nrun missing')).toEqual([]);
  });

  it('yields a flagged prefix invocation separated by tabs', () => {
    expect(npmInvocations('npm\t--prefix\tagent-lint\trun\tmissing')).toEqual([{ name: 'missing', offset: 28, prefix: 'agent-lint' }]);
  });

  it('yields nothing for unrecognised flag-like tokens before the command and resumes after a failed attempt', () => {
    expect(npmInvocations('npm --loglevel=info run missing')).toEqual([]);
    expect(npmInvocations('npm -q run missing')).toEqual([]);
    expect(npmInvocations('npm -C agent-lint run missing')).toEqual([]);
    expect(npmInvocations('npm -w run missing')).toEqual([]);
    expect(npmInvocations('npm --workspace=web run missing')).toEqual([]);
    expect(npmInvocations('npm --silentx run missing')).toEqual([]);
    expect(npmInvocations('npm --s run missing')).toEqual([]);
    expect(npmInvocations('npm --prefix agent-lint --loglevel=info run missing')).toEqual([]);
    expect(npmInvocations('npm --loglevel=info run missing npm run found')).toEqual([{ name: 'found', offset: 40, prefix: undefined }]);
  });

  it('yields each shorthand as its own name and nothing for a longer shorthand-like token', () => {
    expect(npmInvocations('npm test')).toEqual([{ name: 'test', offset: 4, prefix: undefined }]);
    expect(npmInvocations('npm start')).toEqual([{ name: 'start', offset: 4, prefix: undefined }]);
    expect(npmInvocations('npm stop')).toEqual([{ name: 'stop', offset: 4, prefix: undefined }]);
    expect(npmInvocations('npm restart')).toEqual([{ name: 'restart', offset: 4, prefix: undefined }]);
    expect(npmInvocations('npm --silent test')).toEqual([{ name: 'test', offset: 13, prefix: undefined }]);
    expect(npmInvocations('npm -s test')).toEqual([{ name: 'test', offset: 7, prefix: undefined }]);
    expect(npmInvocations('npm test:')).toEqual([{ name: 'test', offset: 4, prefix: undefined }]);
    expect(npmInvocations('npm --prefix agent-lint test')).toEqual([{ name: 'test', offset: 24, prefix: 'agent-lint' }]);
    expect(npmInvocations('npm --prefix first --prefix=second test')).toEqual([{ name: 'test', offset: 35, prefix: 'second' }]);
    expect(npmInvocations('npm tester')).toEqual([]);
  });

  it('yields nothing for aliases, builtins, and other package managers', () => {
    expect(npmInvocations('npm rum missing')).toEqual([]);
    expect(npmInvocations('npm urn missing')).toEqual([]);
    expect(npmInvocations('npm t')).toEqual([]);
    expect(npmInvocations('npm tst')).toEqual([]);
    expect(npmInvocations('npm --silent rum missing')).toEqual([]);
    expect(npmInvocations('npm ci')).toEqual([]);
    expect(npmInvocations('npm install')).toEqual([]);
    expect(npmInvocations('npm audit')).toEqual([]);
    expect(npmInvocations('npm view')).toEqual([]);
    expect(npmInvocations('npm --silent ci')).toEqual([]);
    expect(npmInvocations('npx run missing')).toEqual([]);
    expect(npmInvocations('pnpm run missing')).toEqual([]);
    expect(npmInvocations('yarn run missing')).toEqual([]);
    expect(npmInvocations('bun run missing')).toEqual([]);
  });

  it('skips env as a special built-in script but still yields envx', () => {
    expect(npmInvocations('npm run env')).toEqual([]);
    expect(npmInvocations('npm run-script env')).toEqual([]);
    expect(npmInvocations('npm --silent run env')).toEqual([]);
    expect(npmInvocations('npm run env:')).toEqual([]);
    expect(npmInvocations('npm run envx')).toEqual([{ name: 'envx', offset: 8, prefix: undefined }]);
  });
});
