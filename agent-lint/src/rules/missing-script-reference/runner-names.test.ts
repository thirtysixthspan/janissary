import { describe, expect, it } from 'vitest';
import { runnerNames } from './runner-names.js';

describe('runnerNames', () => {
  it('yields the name, the runner directory, and both offsets for each runner form', () => {
    expect(runnerNames('scripts/run.mjs check-diff')).toEqual([
      { name: 'check-diff', offset: 16, directory: 'scripts/', runnerOffset: 0 },
    ]);
    expect(runnerNames('`./scripts/run.mjs check-diff --quiet`')).toEqual([
      { name: 'check-diff', offset: 19, directory: './scripts/', runnerOffset: 1 },
    ]);
    expect(runnerNames('node $janissary/scripts/run.mjs e2e/session.mjs')).toEqual([
      { name: 'e2e/session.mjs', offset: 32, directory: '$janissary/scripts/', runnerOffset: 5 },
    ]);
  });

  it('yields every name on a line in text order', () => {
    expect(runnerNames('scripts/run.mjs one && scripts/run.mjs two')).toEqual([
      { name: 'one', offset: 16, directory: 'scripts/', runnerOffset: 0 },
      { name: 'two', offset: 39, directory: 'scripts/', runnerOffset: 23 },
    ]);
  });

  it('reads a name after several spaces and tabs', () => {
    expect(runnerNames('scripts/run.mjs \t name')).toEqual([
      { name: 'name', offset: 18, directory: 'scripts/', runnerOffset: 0 },
    ]);
  });

  it('reads a name that starts with a digit or holds an underscore whole', () => {
    expect(runnerNames('scripts/run.mjs 2fa')).toEqual([
      { name: '2fa', offset: 16, directory: 'scripts/', runnerOffset: 0 },
    ]);
    expect(runnerNames('scripts/run.mjs my_script')).toEqual([
      { name: 'my_script', offset: 16, directory: 'scripts/', runnerOffset: 0 },
    ]);
  });

  it('yields nothing for a name that starts with a period, an underscore, or a slash', () => {
    expect(runnerNames('scripts/run.mjs ./name')).toEqual([]);
    expect(runnerNames('scripts/run.mjs _name')).toEqual([]);
    expect(runnerNames('scripts/run.mjs /name')).toEqual([]);
  });

  it('reads a name after a runner path in double or single quotes', () => {
    expect(runnerNames('"$janissary/scripts/run.mjs" name')).toEqual([
      { name: 'name', offset: 29, directory: '$janissary/scripts/', runnerOffset: 1 },
    ]);
    expect(runnerNames("'scripts/run.mjs' name")).toEqual([
      { name: 'name', offset: 18, directory: 'scripts/', runnerOffset: 1 },
    ]);
  });

  it('yields nothing when the closing quote does not pair with one directly before the runner', () => {
    expect(runnerNames('bash -c "node scripts/run.mjs" name')).toEqual([]);
    expect(runnerNames('\'scripts/run.mjs" name')).toEqual([]);
  });

  it('leaves the periods at the end of a name out and keeps the ones inside it', () => {
    expect(runnerNames('scripts/run.mjs name.')).toEqual([
      { name: 'name', offset: 16, directory: 'scripts/', runnerOffset: 0 },
    ]);
    expect(runnerNames('scripts/run.mjs name... then')).toEqual([
      { name: 'name', offset: 16, directory: 'scripts/', runnerOffset: 0 },
    ]);
    expect(runnerNames('scripts/run.mjs e2e/session.mjs.')).toEqual([
      { name: 'e2e/session.mjs', offset: 16, directory: 'scripts/', runnerOffset: 0 },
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

  it('yields nothing for a name whose period runs into a placeholder or variable', () => {
    expect(runnerNames('scripts/run.mjs name.<x>')).toEqual([]);
    expect(runnerNames('scripts/run.mjs name.$NAME')).toEqual([]);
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
