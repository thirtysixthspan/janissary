import { describe, expect, it } from 'vitest';
import { scanRunners } from './runner-names.js';

function namesInCode(text: string) {
  return scanRunners(text, () => true).names;
}

describe('scanRunners', () => {
  it('skips repeated runner substrings inside one word even before a possible argument', () => {
    const word = 'x' + 'scripts/run.mjs'.repeat(100_000);
    expect(scanRunners(word + ' build', () => false)).toEqual({
      names: [],
      argumentOffsets: new Set(),
    });
  });

  it('skips repeated slash-separated runner segments without arguments', () => {
    const path = 'scripts/run.mjs/'.repeat(100_000);
    expect(scanRunners(path, () => true)).toEqual({
      names: [],
      argumentOffsets: new Set(),
    });
  });

  it('keeps the full directory and offsets of a nested runner after a long word', () => {
    const prefix = 'x' + 'scripts/run.mjs'.repeat(100_000) + '\n';
    const text = prefix + './tools/scripts/run.mjs build';
    expect(scanRunners(text, () => true)).toEqual({
      names: [{
        name: 'build',
        offset: prefix.length + 24,
        directory: './tools/scripts/',
        runnerOffset: prefix.length,
      }],
      argumentOffsets: new Set([prefix.length + 24]),
    });
  });

  it('collects code names and the paths to skip across code and prose', () => {
    const code = [
      'scripts/run.mjs build',
      'scripts/run.mjs "quoted.sh"',
      'git add scripts/run.mjs ordinary.sh',
    ].join('\n');
    const text = code + '\nSee scripts/run.mjs example.sh';
    const { names, argumentOffsets } = scanRunners(text, (offset) => offset < code.length);

    expect(names).toEqual([{ name: 'build', offset: 16, directory: 'scripts/', runnerOffset: 0 }]);
    expect([...argumentOffsets]).toEqual([
      text.indexOf('build'),
      text.indexOf('quoted.sh'),
      text.indexOf('example.sh'),
    ]);
  });

  it.each([
    ['a quoted variable', '"$dir"/scripts/run.mjs e2e/x.mjs; '],
    ['a substitution in the same quotes', '"$(pwd)/scripts/run.mjs" e2e/x.mjs; '],
  ])('records the first argument and no name for 8,000 runners joined to %s on one line', (_, command) => {
    const { names, argumentOffsets } = scanRunners(command.repeat(8000), () => true);
    const argument = command.indexOf('e2e/x.mjs');
    expect(names).toEqual([]);
    expect([...argumentOffsets]).toEqual(
      Array.from({ length: 8000 }, (_, index) => index * command.length + argument),
    );
  });
});

describe('scanRunners names in code', () => {
  it('keeps every name and absolute offset across 16,000 independent lines', () => {
    const line = 'node scripts/run.mjs build\n';
    const count = 16_000;
    const names = namesInCode(line.repeat(count));
    expect(names).toHaveLength(count);
    expect(names.every(({ name, offset, runnerOffset }, index) =>
      name === 'build' && offset === index * line.length + 21 && runnerOffset === index * line.length + 5
    )).toBe(true);
  });

  it.each([
    ['separate commands', ''],
    ['separate commands in an open quote', 'bash -c "'],
  ])('reads every name from 8,000 %s on one line', (_, lead) => {
    const command = 'scripts/run.mjs name; ';
    const offsets = namesInCode(lead + command.repeat(8000)).map(({ offset }) => offset);
    expect(offsets).toEqual(
      Array.from({ length: 8000 }, (_, index) => lead.length + index * command.length + 16),
    );
  });

  it('reads only the first name from 8,000 runners in one command', () => {
    expect(namesInCode('scripts/run.mjs name '.repeat(8000))).toEqual([
      { name: 'name', offset: 16, directory: 'scripts/', runnerOffset: 0 },
    ]);
  });

  it('keeps an operand across consecutive LF and CRLF continuations until the next command', () => {
    const text = 'git \\\n  add \\\r\n  scripts/run.mjs operand\r\nscripts/run.mjs next';
    expect(namesInCode(text).map(({ name }) => name)).toEqual(['next']);
  });

  it('yields the name, the runner directory, and both offsets for each runner form', () => {
    expect(namesInCode('scripts/run.mjs check-diff')).toEqual([
      { name: 'check-diff', offset: 16, directory: 'scripts/', runnerOffset: 0 },
    ]);
    expect(namesInCode('`./scripts/run.mjs check-diff --quiet`')).toEqual([
      { name: 'check-diff', offset: 19, directory: './scripts/', runnerOffset: 1 },
    ]);
    expect(namesInCode('node $janissary/scripts/run.mjs e2e/session.mjs')).toEqual([
      { name: 'e2e/session.mjs', offset: 32, directory: '$janissary/scripts/', runnerOffset: 5 },
    ]);
  });

  it('yields every name on a line in text order', () => {
    expect(namesInCode('scripts/run.mjs one && scripts/run.mjs two')).toEqual([
      { name: 'one', offset: 16, directory: 'scripts/', runnerOffset: 0 },
      { name: 'two', offset: 39, directory: 'scripts/', runnerOffset: 23 },
    ]);
  });

  it('starts each runner directory immediately after an adjacent ampersand operator', () => {
    expect(namesInCode('true&scripts/run.mjs one')).toEqual([
      { name: 'one', offset: 21, directory: 'scripts/', runnerOffset: 5 },
    ]);
    expect(namesInCode('true&&./scripts/run.mjs two')).toEqual([
      { name: 'two', offset: 24, directory: './scripts/', runnerOffset: 6 },
    ]);
  });

  it('reads a name after several spaces and tabs', () => {
    expect(namesInCode('scripts/run.mjs \t name')).toEqual([
      { name: 'name', offset: 18, directory: 'scripts/', runnerOffset: 0 },
    ]);
  });

  it('reads a name that starts with a digit or holds an underscore whole', () => {
    expect(namesInCode('scripts/run.mjs 2fa')).toEqual([
      { name: '2fa', offset: 16, directory: 'scripts/', runnerOffset: 0 },
    ]);
    expect(namesInCode('scripts/run.mjs my_script')).toEqual([
      { name: 'my_script', offset: 16, directory: 'scripts/', runnerOffset: 0 },
    ]);
  });

  it('yields nothing for a name that starts with a period, an underscore, or a slash', () => {
    expect(namesInCode('scripts/run.mjs ./name')).toEqual([]);
    expect(namesInCode('scripts/run.mjs _name')).toEqual([]);
    expect(namesInCode('scripts/run.mjs /name')).toEqual([]);
  });

  it('reads a name after a runner path in double or single quotes', () => {
    expect(namesInCode('"$janissary/scripts/run.mjs" name')).toEqual([
      { name: 'name', offset: 29, directory: '$janissary/scripts/', runnerOffset: 1 },
    ]);
    expect(namesInCode("'scripts/run.mjs' name")).toEqual([
      { name: 'name', offset: 18, directory: 'scripts/', runnerOffset: 1 },
    ]);
  });

  it('yields nothing when the closing quote does not pair with one directly before the runner', () => {
    expect(namesInCode('bash -c "node scripts/run.mjs" name')).toEqual([]);
    expect(namesInCode('\'scripts/run.mjs" name')).toEqual([]);
  });

  it('leaves the periods at the end of a name out and keeps the ones inside it', () => {
    expect(namesInCode('scripts/run.mjs name.')).toEqual([
      { name: 'name', offset: 16, directory: 'scripts/', runnerOffset: 0 },
    ]);
    expect(namesInCode('scripts/run.mjs name... then')).toEqual([
      { name: 'name', offset: 16, directory: 'scripts/', runnerOffset: 0 },
    ]);
    expect(namesInCode('scripts/run.mjs e2e/session.mjs.')).toEqual([
      { name: 'e2e/session.mjs', offset: 16, directory: 'scripts/', runnerOffset: 0 },
    ]);
  });

  it('keeps a long internal run of periods and removes only trailing periods', () => {
    const periods = '.'.repeat(100_000);
    const name = `a${periods}b`;
    const expected = [{ name, offset: 16, directory: 'scripts/', runnerOffset: 0 }];
    expect(namesInCode(`scripts/run.mjs ${name}`)).toEqual(expected);
    expect(namesInCode(`scripts/run.mjs ${name}${periods}`)).toEqual(expected);
  });

  it('yields nothing for a bare runner, a comment, a flag, or a quoted name', () => {
    expect(namesInCode('scripts/run.mjs')).toEqual([]);
    expect(namesInCode('`scripts/run.mjs` name')).toEqual([]);
    expect(namesInCode('scripts/run.mjs   # lists all scripts')).toEqual([]);
    expect(namesInCode('scripts/run.mjs --help')).toEqual([]);
    expect(namesInCode('scripts/run.mjs "name"')).toEqual([]);
  });

  it('yields nothing for a name that is or ends in a placeholder or variable', () => {
    expect(namesInCode('scripts/run.mjs <name>')).toEqual([]);
    expect(namesInCode('scripts/run.mjs name-<x>')).toEqual([]);
    expect(namesInCode('scripts/run.mjs $NAME')).toEqual([]);
    expect(namesInCode('scripts/run.mjs name-$NAME')).toEqual([]);
    expect(namesInCode('scripts/run.mjs name-"$NAME"')).toEqual([]);
    expect(namesInCode("scripts/run.mjs name-'<x>'")).toEqual([]);
  });

  it('yields nothing for a name whose period runs into a placeholder or variable', () => {
    expect(namesInCode('scripts/run.mjs name.<x>')).toEqual([]);
    expect(namesInCode('scripts/run.mjs name.$NAME')).toEqual([]);
  });

  it.each(['check-*', 'check-?', 'check-{diff,plan}', 'check-}', 'check-<', 'check->'])(
    'yields nothing for the name %s, which a placeholder character directly follows',
    (name) => {
      expect(namesInCode(`scripts/run.mjs ${name}`)).toEqual([]);
    },
  );

  it.each([
    'check-diff:fast', 'a+b', 'a@b', 'a=b', 'a~b', 'a%b', 'a#b', 'a!b', 'a,b', 'café', 'école', 'cafe\u0301s',
  ])('reads the name %s whole', (name) => {
    expect(namesInCode(`scripts/run.mjs ${name} next`)).toEqual([
      { name, offset: 16, directory: 'scripts/', runnerOffset: 0 },
    ]);
  });

  it.each([
    ['an escaped space', String.raw`my\ dir/x.sh`, 'my dir/x.sh'],
    ['an escaped ampersand', String.raw`a\&b`, 'a&b'],
    ['an escaped dollar sign', String.raw`a\$b`, 'a$b'],
  ])('reads a name that holds %s without its backslash', (_, written, name) => {
    expect(namesInCode(`scripts/run.mjs ${written} next`).map((found) => found.name)).toEqual([name]);
  });

  it.each([
    ['a colon', 'name: then'],
    ['a comma', 'name, then'],
    ['an exclamation mark', 'name!'],
    ['a dash', 'name\u2014then'],
    ['a curly quote', 'name\u201D'],
    ['a line break written as an escape', String.raw`name\n`],
    ['an operator', 'name;then'],
    ['a closing parenthesis', 'name)'],
    ['the quote that closes a JSON value', 'name"}'],
  ])('leaves %s after a name out of it', (_, rest) => {
    expect(namesInCode(`scripts/run.mjs ${rest}`).map(({ name }) => name)).toEqual(['name']);
  });

  it('yields nothing for a name that is quoted in part', () => {
    expect(namesInCode('scripts/run.mjs check-"diff"')).toEqual([]);
    expect(namesInCode("scripts/run.mjs check-'diff'")).toEqual([]);
  });

  it('reads the directory of a quoted runner whose path holds an ampersand', () => {
    expect(namesInCode('"a&b/scripts/run.mjs" name')).toEqual([
      { name: 'name', offset: 22, directory: 'a&b/scripts/', runnerOffset: 1 },
    ]);
  });

  it('yields nothing for a name on the next line', () => {
    expect(namesInCode('scripts/run.mjs\nname')).toEqual([]);
    expect(namesInCode('scripts/run.mjs \r\nname')).toEqual([]);
  });

  it.each([
    ['an LF continuation', 'scripts/run.mjs \\\n  ', 'name'],
    ['a CRLF continuation', 'scripts/run.mjs \\\r\n  ', 'name'],
    ['a continuation with no indent', 'scripts/run.mjs \\\n', 'name'],
    ['a continuation with no space before it', 'scripts/run.mjs\\\n  ', 'name'],
    ['a line that holds only a continuation', 'scripts/run.mjs \\\n  \\\n\t', 'name'],
    ['a continuation after a quoted runner', '"scripts/run.mjs" \\\n  ', 'name'],
    ['a continuation in an open quote', 'bash -c "scripts/run.mjs \\\n  ', 'name"'],
  ])('reads a name after %s', (_, lead, rest) => {
    const names = namesInCode(lead + rest);
    expect(names.map(({ name, offset }) => ({ name, offset }))).toEqual([
      { name: 'name', offset: lead.length },
    ]);
  });

  it.each([
    ['an escaped backslash before the line break', 'scripts/run.mjs \\\\\nname'],
    ['a space between the backslash and the line break', 'scripts/run.mjs \\ \nname'],
    ['a blank line after a continuation', 'scripts/run.mjs \\\n\nname'],
    ['a comment after a continuation', 'scripts/run.mjs \\\n  # name'],
    ['a continuation when the runner is an operand', 'git add scripts/run.mjs \\\n  name'],
  ])('yields nothing for %s', (_, text) => {
    expect(namesInCode(text)).toEqual([]);
  });

  it('reads a name after 100,000 continued lines', () => {
    const lead = 'scripts/run.mjs ' + '\\\n  '.repeat(100_000);
    expect(namesInCode(lead + 'name')).toEqual([
      { name: 'name', offset: lead.length, directory: 'scripts/', runnerOffset: 0 },
    ]);
  });

  it('rejects a directory that only ends in scripts', () => {
    expect(namesInCode('my-scripts/run.mjs name')).toEqual([]);
  });

  it('reads the first word of a sentence that starts with the runner as a name', () => {
    expect(namesInCode('scripts/run.mjs is the runner').map(({ name }) => name)).toEqual(['is']);
  });

  it.each([
    ['a subcommand', 'git add scripts/run.mjs name'],
    ['a sentence that says run earlier', 'Run git add scripts/run.mjs name'],
    ['a word that ends in a hash', 'git add a# scripts/run.mjs name'],
    ['an unknown prefix', 'sudo ./scripts/run.mjs name'],
    ['a nested substitution', 'cp $(dirname $(pwd)) scripts/run.mjs name'],
    ['a flag of another command', 'wc -l scripts/run.mjs name'],
    ['an option separator', 'git diff -- scripts/run.mjs name'],
    ['a quoted argument', 'git commit -m "text" scripts/run.mjs name'],
    ['a quoted argument holding an operator', "git commit -m 'a && b' scripts/run.mjs name"],
    ['a quoted command', '"$tool" scripts/run.mjs name'],
    ['a substitution', 'cp $(pwd)/file scripts/run.mjs name'],
    ['a command after an operator', 'node a.mjs && git add scripts/run.mjs name'],
    ['a continued line', 'git add \\\n  scripts/run.mjs name'],
    ['a command in a comment', '# git add scripts/run.mjs name'],
    ['a search for the word run', 'grep run scripts/run.mjs name'],
    ['an escaped operator', String.raw`find . -exec cat \; scripts/run.mjs name`],
    ['a quoted operator in an open quote', `bash -c "git commit -m 'a && -b c' scripts/run.mjs name"`],
  ])('yields nothing when the runner is an operand after %s', (_, text) => {
    expect(namesInCode(text)).toEqual([]);
  });

  it('yields nothing when a quoted runner is an operand', () => {
    expect(namesInCode('git add "scripts/run.mjs" name')).toEqual([]);
  });

  it('reads only the first name when a runner is an argument of another runner', () => {
    expect(namesInCode('scripts/run.mjs one scripts/run.mjs two').map(({ name }) => name)).toEqual([
      'one',
    ]);
  });

  it.each(['if', 'else', 'while', 'until', 'do', 'env', 'exec', 'time', '!', '{'])(
    'reads a runner name directly after %s',
    (prefix) => {
      const names = namesInCode(`${prefix} scripts/run.mjs name`);
      expect(names.map(({ name }) => name)).toEqual(['name']);
    },
  );

  it.each([
    ['node', 'node scripts/run.mjs name'],
    ['node and a flag', 'node --no-warnings scripts/run.mjs name'],
    ['an assignment', 'LOG=1 scripts/run.mjs name'],
    ['a quoted assignment holding a space', 'LOG="a b" scripts/run.mjs name'],
    ['an assignment from a substitution', 'LOG=$(git log) scripts/run.mjs name'],
    ['an assignment with a quoted closing parenthesis', 'LOG=$(printf ")" $(pwd)) scripts/run.mjs name'],
    ['&&', 'git add a && scripts/run.mjs name'],
    ['||', 'git add a || scripts/run.mjs name'],
    ['a pipe', 'git ls-files | xargs -0 scripts/run.mjs name'],
    ['a semicolon', 'git add a; scripts/run.mjs name'],
    ['an open substitution', 'echo $(scripts/run.mjs name)'],
    ['an open quote', 'bash -c "node scripts/run.mjs name"'],
    ['a single quote', "bash -c 'node scripts/run.mjs name'"],
    ['a single quote left open on its line', "bash -c 'node scripts/run.mjs name\necho done'"],
    ['a shell keyword', 'if true; then scripts/run.mjs name; fi'],
    ['a prompt', '$ scripts/run.mjs name'],
    ['a key', '- run: scripts/run.mjs name'],
    ['a list number', '1. scripts/run.mjs name'],
    ['a continued line', 'node \\\r\n  scripts/run.mjs name'],
    ['the line after another command', 'git add a\nscripts/run.mjs name'],
    ['a code span after another command', '`git add` then `scripts/run.mjs name`'],
    ['a comment marker', '# scripts/run.mjs name'],
    ['a comment ending in run', 'git add a # then run scripts/run.mjs name'],
    ['a sentence ending in run', 'Then run scripts/run.mjs name'],
  ])('reads a name when the runner is run after %s', (_, text) => {
    expect(namesInCode(text).map(({ name }) => name)).toEqual(['name']);
  });
});
