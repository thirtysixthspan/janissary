import { describe, expect, it } from 'vitest';
import { runnerNames } from './runner-names.js';

describe('runnerNames', () => {
  it('yields the name, its offset, and the runner path for each runner form', () => {
    expect(runnerNames('scripts/run.mjs check-diff')).toEqual([
      { name: 'check-diff', offset: 16, runner: 'scripts/run.mjs' },
    ]);
    expect(runnerNames('`./scripts/run.mjs check-diff --quiet`')).toEqual([
      { name: 'check-diff', offset: 19, runner: './scripts/run.mjs' },
    ]);
    expect(runnerNames('node $janissary/scripts/run.mjs e2e/session.mjs')).toEqual([
      { name: 'e2e/session.mjs', offset: 32, runner: '$janissary/scripts/run.mjs' },
    ]);
  });

  it('yields every name on a line in text order', () => {
    expect(runnerNames('scripts/run.mjs one && scripts/run.mjs two')).toEqual([
      { name: 'one', offset: 16, runner: 'scripts/run.mjs' },
      { name: 'two', offset: 39, runner: 'scripts/run.mjs' },
    ]);
  });

  it('reads a name after several spaces and tabs', () => {
    expect(runnerNames('scripts/run.mjs \t name')).toEqual([
      { name: 'name', offset: 18, runner: 'scripts/run.mjs' },
    ]);
  });

  it('yields nothing for a bare runner, a comment, a flag, or a quoted name', () => {
    expect(runnerNames('scripts/run.mjs')).toEqual([]);
    expect(runnerNames('`scripts/run.mjs` name')).toEqual([]);
    expect(runnerNames('scripts/run.mjs   # lists all scripts')).toEqual([]);
    expect(runnerNames('scripts/run.mjs --help')).toEqual([]);
    expect(runnerNames('scripts/run.mjs "name"')).toEqual([]);
  });

  it('yields nothing for a name that is or ends in a placeholder or variable', () => {
    expect(runnerNames('scripts/run.mjs <name>')).toEqual([]);
    expect(runnerNames('scripts/run.mjs name-<x>')).toEqual([]);
    expect(runnerNames('scripts/run.mjs $NAME')).toEqual([]);
    expect(runnerNames('scripts/run.mjs name-$NAME')).toEqual([]);
  });

  it('yields nothing for a name on the next line', () => {
    expect(runnerNames('scripts/run.mjs\nname')).toEqual([]);
    expect(runnerNames('scripts/run.mjs \r\nname')).toEqual([]);
  });

  it('yields nothing for a file or directory that only ends like the runner', () => {
    expect(runnerNames('other-run.mjs name')).toEqual([]);
    expect(runnerNames('scripts/other-run.mjs name')).toEqual([]);
    expect(runnerNames('my-scripts/run.mjs name')).toEqual([]);
  });
});
