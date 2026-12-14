import { describe, expect, it } from 'vitest';
import { npmInvocations } from './invocations.js';

describe('npmInvocations', () => {
  it('yields the name at its offset for run and run-script', () => {
    expect(npmInvocations('npm run build')).toEqual([{ name: 'build', offset: 8 }]);
    expect(npmInvocations('npm run-script build')).toEqual([{ name: 'build', offset: 15 }]);
  });

  it('yields two occurrences on one line in text order with their own offsets', () => {
    expect(npmInvocations('npm run build npm run build')).toEqual([
      { name: 'build', offset: 8 },
      { name: 'build', offset: 22 },
    ]);
  });

  it('ignores arguments after the name and still finds a later invocation', () => {
    expect(npmInvocations('npm run build -- --quiet')).toEqual([{ name: 'build', offset: 8 }]);
    expect(npmInvocations('npm run build -- --quiet npm run lint')).toEqual([
      { name: 'build', offset: 8 },
      { name: 'lint', offset: 33 },
    ]);
  });

  it('strips exactly one trailing colon from the name', () => {
    expect(npmInvocations('npm run build:')).toEqual([{ name: 'build', offset: 8 }]);
    expect(npmInvocations('npm run build::')).toEqual([{ name: 'build:', offset: 8 }]);
    expect(npmInvocations('npm run check:diff')).toEqual([{ name: 'check:diff', offset: 8 }]);
    expect(npmInvocations('npm run :')).toEqual([]);
    expect(npmInvocations('npm run ::')).toEqual([{ name: ':', offset: 8 }]);
  });

  it('ends the name at following punctuation', () => {
    expect(npmInvocations('npm run build.')).toEqual([{ name: 'build', offset: 8 }]);
    expect(npmInvocations('npm run build,')).toEqual([{ name: 'build', offset: 8 }]);
    expect(npmInvocations('(npm run build)')).toEqual([{ name: 'build', offset: 9 }]);
  });

  it('matches runs of spaces and tabs in each separator position', () => {
    expect(npmInvocations('npm   run   build')).toEqual([{ name: 'build', offset: 12 }]);
    expect(npmInvocations('npm\trun build')).toEqual([{ name: 'build', offset: 8 }]);
    expect(npmInvocations('npm run\tbuild')).toEqual([{ name: 'build', offset: 8 }]);
    expect(npmInvocations('npm\trun\tbuild')).toEqual([{ name: 'build', offset: 8 }]);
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
      { name: 'build', offset: 23 },
    ]);
  });

  it('yields a name inside a fence and an inline code span', () => {
    expect(npmInvocations('```\nnpm run build\n```')).toEqual([{ name: 'build', offset: 12 }]);
    expect(npmInvocations('see `npm run build` now')).toEqual([{ name: 'build', offset: 13 }]);
  });

  it('returns an empty array for empty text and text with no invocation', () => {
    expect(npmInvocations('')).toEqual([]);
    expect(npmInvocations('hello world')).toEqual([]);
  });

  it('does not yet match flags before run or shorthands, and yields env as a name', () => {
    expect(npmInvocations('npm --silent run build')).toEqual([]);
    expect(npmInvocations('npm test')).toEqual([]);
    expect(npmInvocations('npm run env')).toEqual([{ name: 'env', offset: 8 }]);
  });
});
