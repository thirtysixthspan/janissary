import { describe, expect, it } from 'vitest';
import { SERVE_USAGE, parseServeArgument } from './parse-argument.js';

describe('parseServeArgument', () => {
  it.each([
    ['web', { path: '.' }],
    ['web site', { path: 'site' }],
    ['web ../docs', { path: '../docs' }],
    ['web "My Site" --port 8080', { path: 'My Site', port: '8080' }],
    ["web 'My Site'", { path: 'My Site' }],
    ['web --port 8080 site', { path: 'site', port: '8080' }],
    ['web site --port 8080', { path: 'site', port: '8080' }],
    ['web --port 8080', { path: '.', port: '8080' }],
    [String.raw`web My\ Site`, undefined],
    [String.raw`web C:\site`, { path: String.raw`C:\site` }],
    ['WEB site', { path: 'site' }],
    ['web --port 80', { path: '.', port: '80' }],
    ['web --port 70000', { path: '.', port: '70000' }],
  ])('parses %j into a target or a usage error', (argument, expected) => {
    expect(parseServeArgument(argument)).toEqual(expected ?? { error: SERVE_USAGE });
  });

  it.each([
    [''],
    ['docs'],
    ['web a b'],
    ['web --verbose'],
    ['web site --open'],
    ['web --port'],
    ['web site --port'],
    ['web --port 8o'],
    ['web --port -1'],
    ['web --port 80 --port 81'],
    ['web "unterminated'],
  ])('answers the usage line for %j', (argument) => {
    expect(parseServeArgument(argument)).toEqual({ error: SERVE_USAGE });
  });

  it('takes a backslash literally rather than as an escape', () => {
    expect(parseServeArgument(String.raw`web a\b`)).toEqual({ path: String.raw`a\b` });
  });
});
