import { describe, expect, it } from 'vitest';
import { parseScript } from './script.mjs';

function parse(...lines) {
  return parseScript(lines.join('\n'));
}

const BOM = '\u{FEFF}';

describe('parseScript passages', () => {
  it('numbers passages in script order and ignores direction prose', () => {
    const result = parse(
      '# Demo',
      'Open the thing.',
      '> First spoken line.',
      '',
      'Click it.',
      '> Second spoken line.',
    );
    expect(result.problems).toEqual([]);
    expect(result.passages).toEqual([
      { number: 1, line: 3, clips: [{ text: 'First spoken line.', line: 3, precedingHold: 0 }], trailingHold: 0 },
      { number: 2, line: 6, clips: [{ text: 'Second spoken line.', line: 6, precedingHold: 0 }], trailingHold: 0 },
    ]);
  });

  it('joins consecutive quote lines into one passage', () => {
    const result = parse('> line one', '> line two', '>   line   three');
    expect(result.passages).toHaveLength(1);
    expect(result.passages[0].clips[0].text).toBe('line one line two line three');
    expect(result.passages[0].clips[0].line).toBe(1);
  });

  it('ends a passage at a blank line so the next group is new', () => {
    const result = parse('> one', '', '> two');
    expect(result.passages.map((passage) => passage.number)).toEqual([1, 2]);
    expect(result.passages[1].line).toBe(3);
  });

  it('accepts up to three leading spaces before the quote mark', () => {
    const result = parse('   > spoken', '    > not spoken');
    expect(result.passages).toHaveLength(1);
    expect(result.passages[0].clips[0].text).toBe('spoken');
    expect(result.problems).toEqual([{ line: 2, message: 'unmarked line directly under a passage' }]);
  });

  it('accepts a quote marker with no following space', () => {
    const result = parse('>spoken');
    expect(result.passages).toEqual([
      { number: 1, line: 1, clips: [{ text: 'spoken', line: 1, precedingHold: 0 }], trailingHold: 0 },
    ]);
    expect(result.problems).toEqual([]);
  });

  it('accepts no following space after up to three leading spaces', () => {
    const result = parse('   >spoken', '    >not spoken');
    expect(result.passages).toHaveLength(1);
    expect(result.passages[0].clips[0].text).toBe('spoken');
    expect(result.problems).toEqual([{ line: 2, message: 'unmarked line directly under a passage' }]);
  });

  it('recognises a passage on a first line beginning with a byte-order mark', () => {
    const result = parse(`${BOM}> spoken`);
    expect(result.passages).toEqual([
      { number: 1, line: 1, clips: [{ text: 'spoken', line: 1, precedingHold: 0 }], trailingHold: 0 },
    ]);
    expect(result.problems).toEqual([]);
  });

  it('strips only one leading byte-order mark', () => {
    const result = parse(`${BOM}${BOM}> spoken`);
    expect(result.passages).toEqual([]);
    expect(result.problems).toEqual([]);
  });

  it('recognises a byte-order mark passage in a CRLF script', () => {
    const result = parseScript(`${BOM}> spoken\r\n> again\r\n`);
    expect(result.passages).toEqual([
      { number: 1, line: 1, clips: [{ text: 'spoken again', line: 1, precedingHold: 0 }], trailingHold: 0 },
    ]);
    expect(result.problems).toEqual([]);
  });

  it('starts no passage from quote marks inside a fence', () => {
    const result = parse('```', '> not spoken', '[hold 1s]', '[x](y.md)', 'Voice: George', '```', '> spoken');
    expect(result.passages).toEqual([
      { number: 1, line: 7, clips: [{ text: 'spoken', line: 7, precedingHold: 0 }], trailingHold: 0 },
    ]);
    expect(result.standaloneHolds).toEqual([]);
    expect(result.links).toEqual([]);
    expect(result.voice).toBeUndefined();
    expect(result.problems).toEqual([]);
  });

  it('recognises a fence opening on a first line beginning with a byte-order mark', () => {
    const result = parse(BOM + '```', '> hidden', '```', '> spoken');
    expect(result.passages).toEqual([
      { number: 1, line: 4, clips: [{ text: 'spoken', line: 4, precedingHold: 0 }], trailingHold: 0 },
    ]);
    expect(result.problems).toEqual([]);
  });

  it('reports an unclosed fence at its opening line', () => {
    const result = parse('```markdown', '> hidden', 'still hidden');
    expect(result.passages).toEqual([]);
    expect(result.problems).toEqual([{ line: 1, message: 'unclosed code fence' }]);
  });

  it('keeps a tilde fence open until a tilde delimiter', () => {
    const result = parse('~~~', '```', '> hidden', '~~~', '> spoken');
    expect(result.passages).toHaveLength(1);
    expect(result.problems).toEqual([]);
  });

  it('keeps a longer fence open past a shorter nested fence example', () => {
    const result = parse(
      '````markdown',
      '```js',
      '> hidden',
      '[hold 1s]',
      '[x](y.md)',
      '```',
      'Voice: George',
      '````',
      '> spoken',
    );
    expect(result.passages).toEqual([
      { number: 1, line: 9, clips: [{ text: 'spoken', line: 9, precedingHold: 0 }], trailingHold: 0 },
    ]);
    expect(result.standaloneHolds).toEqual([]);
    expect(result.links).toEqual([]);
    expect(result.voice).toBeUndefined();
    expect(result.problems).toEqual([]);
  });

  it('does not close a fence at a fence line carrying an info string', () => {
    const result = parse('```', '```js', '> hidden', '[x](y.md)', '```', '> spoken');
    expect(result.passages).toEqual([
      { number: 1, line: 6, clips: [{ text: 'spoken', line: 6, precedingHold: 0 }], trailingHold: 0 },
    ]);
    expect(result.links).toEqual([]);
    expect(result.problems).toEqual([]);
  });

  it('closes a fence at a longer run of the same character', () => {
    const result = parse('```', '> hidden', '````', '> spoken');
    expect(result.passages).toEqual([
      { number: 1, line: 4, clips: [{ text: 'spoken', line: 4, precedingHold: 0 }], trailingHold: 0 },
    ]);
    expect(result.problems).toEqual([]);
  });

  it('closes a fence at a run followed only by trailing whitespace', () => {
    const result = parse('```', '> hidden', '``` \t', '> spoken');
    expect(result.passages).toEqual([
      { number: 1, line: 4, clips: [{ text: 'spoken', line: 4, precedingHold: 0 }], trailingHold: 0 },
    ]);
    expect(result.problems).toEqual([]);
  });

  it('keeps a second longer fence open after closing a first fence', () => {
    const result = parse(
      '```',
      '> hidden first',
      '[hold 1s]',
      '[x](first.md)',
      '```',
      '````markdown',
      '```',
      '> hidden second',
      '[hold 2s]',
      '[x](second.md)',
      'Voice: George',
      '````',
      '> spoken',
    );
    expect(result.passages).toEqual([
      { number: 1, line: 13, clips: [{ text: 'spoken', line: 13, precedingHold: 0 }], trailingHold: 0 },
    ]);
    expect(result.standaloneHolds).toEqual([]);
    expect(result.links).toEqual([]);
    expect(result.voice).toBeUndefined();
    expect(result.problems).toEqual([]);
  });

  it('flags an unmarked line under a passage and still parses it', () => {
    const result = parse('> spoken', 'direction [hold 1s] [notes](data/notes.md)');
    expect(result.problems).toEqual([{ line: 2, message: 'unmarked line directly under a passage' }]);
    expect(result.standaloneHolds).toEqual([{ seconds: 1, line: 2, beforePassage: 2 }]);
    expect(result.links).toEqual([{ destination: 'data/notes.md', line: 2 }]);
  });

  it('flags a heading directly under a passage', () => {
    const result = parse('> spoken', '## Next');
    expect(result.problems).toEqual([{ line: 2, message: 'unmarked line directly under a passage' }]);
  });
});

describe('parseScript flattening', () => {
  it('flattens emphasis code links and images in passage text', () => {
    const result = parse(
      '> Speak *gently* and **boldly** ~~softly~~ `*literal*` [linked](x.md) ![alt words](y.md) about snake_case_file.md and \\*star.',
    );
    expect(result.passages[0].clips[0].text)
      .toBe('Speak gently and boldly softly *literal* linked alt words about snake_case_file.md and *star.');
    expect(result.links).toEqual([
      { destination: 'x.md', line: 1 },
      { destination: 'y.md', line: 1 },
    ]);
  });

  it('flattens underscore emphasis in passage text but keeps intraword underscores', () => {
    const result = parse('> Speak _gently_ and __boldly__ about snake_case_file.md.');
    expect(result.passages[0].clips[0].text).toBe('Speak gently and boldly about snake_case_file.md.');
    expect(result.links).toEqual([]);
  });

  it('keeps markup inside a code span literal and uncollected', () => {
    const result = parse('> Say `[hold 9s] [x](y.md)` out loud.');
    expect(result.passages[0].clips[0].text).toBe('Say [hold 9s] [x](y.md) out loud.');
    expect(result.standaloneHolds).toEqual([]);
    expect(result.links).toEqual([]);
    expect(result.problems).toEqual([]);
  });

  it('keeps a single backtick literal inside a double-backtick span', () => {
    const result = parse('> Say ``the ` tick and [hold 9s] [x](y.md)`` out loud.');
    expect(result.passages[0].clips).toEqual([
      { text: 'Say the ` tick and [hold 9s] [x](y.md) out loud.', line: 1, precedingHold: 0 },
    ]);
    expect(result.standaloneHolds).toEqual([]);
    expect(result.links).toEqual([]);
    expect(result.problems).toEqual([]);
  });

  it('keeps an unclosed backtick literal and still collects a following link and hold', () => {
    const result = parse('> Say `oops [x](y.md) and [hold 2s] now.');
    expect(result.passages[0].clips).toEqual([
      { text: 'Say `oops x and', line: 1, precedingHold: 0 },
      { text: 'now.', line: 1, precedingHold: 2 },
    ]);
    expect(result.standaloneHolds).toEqual([]);
    expect(result.links).toEqual([{ destination: 'y.md', line: 1 }]);
    expect(result.problems).toEqual([]);
  });

  it('flattens emphasis inside link text', () => {
    const result = parse('> See [**bold** and *gentle* ~~soft~~](data/notes.md) now.');
    expect(result.passages[0].clips[0].text).toBe('See bold and gentle soft now.');
    expect(result.links).toEqual([{ destination: 'data/notes.md', line: 1 }]);
  });

  it('flattens underscore emphasis inside link text', () => {
    const result = parse('> See [_gentle_ and __bold__](data/notes.md) now.');
    expect(result.passages[0].clips[0].text).toBe('See gentle and bold now.');
    expect(result.links).toEqual([{ destination: 'data/notes.md', line: 1 }]);
  });

  it('flattens a code span filename inside link text', () => {
    const result = parse('> Open the [`notes.md`](data/notes.md) now.');
    expect(result.passages[0].clips[0].text).toBe('Open the notes.md now.');
    expect(result.links).toEqual([{ destination: 'data/notes.md', line: 1 }]);
  });

  it('does not end link text at a bracket inside a code span in link text', () => {
    const result = parse('> Open [`a]b.md`](data/a-b.md) now.');
    expect(result.passages[0].clips[0].text).toBe('Open a]b.md now.');
    expect(result.links).toEqual([{ destination: 'data/a-b.md', line: 1 }]);
  });

  it('flattens escapes inside link text without ending it at an escaped bracket', () => {
    const result = parse(String.raw`> Read [a \] \*star\* file](data/notes.md) now.`);
    expect(result.passages[0].clips[0].text).toBe('Read a ] *star* file now.');
    expect(result.links).toEqual([{ destination: 'data/notes.md', line: 1 }]);
  });

  it('does not end link text at a nested bracket', () => {
    const result = parse('> See [the [inner] notes](data/notes.md) now.');
    expect(result.passages[0].clips[0].text).toBe('See the [inner] notes now.');
    expect(result.links).toEqual([{ destination: 'data/notes.md', line: 1 }]);
  });

  it('collects no link for reference style brackets', () => {
    const result = parse('> See [the words][ref] here.');
    expect(result.links).toEqual([]);
    expect(result.passages[0].clips[0].text).toBe('See [the words][ref] here.');
  });
});

describe('parseScript voice and model overrides', () => {
  it('reads voice and model together from the Setup span', () => {
    const result = parse('## Setup', 'Seed it.', 'Voice: George', 'Model: eleven_v3', '## Demo', '> spoken');
    expect(result.voice).toBe('George');
    expect(result.model).toBe('eleven_v3');
    expect(result.problems).toEqual([]);
  });

  it('reads an override after a Setup heading beginning with a byte-order mark', () => {
    const result = parse(`${BOM}## Setup`, 'Voice: George');
    expect(result.voice).toBe('George');
    expect(result.problems).toEqual([]);
  });

  it('leaves each override undefined when its label is absent', () => {
    const voiceOnly = parse('## setup', 'Voice: George');
    expect(voiceOnly.voice).toBe('George');
    expect(voiceOnly.model).toBeUndefined();
    const modelOnly = parse('## SETUP', 'Model: m1');
    expect(modelOnly.voice).toBeUndefined();
    expect(modelOnly.model).toBe('m1');
  });

  it('flags a duplicate label and an empty value in Setup', () => {
    const result = parse('## Setup', 'Voice: George', 'Voice: Alice', 'Model:   ');
    expect(result.voice).toBe('George');
    expect(result.problems).toEqual([
      { line: 3, message: 'duplicate Voice: line in Setup' },
      { line: 4, message: 'empty Model: value in Setup' },
    ]);
  });

  it('flags a labelled line outside Setup as a problem', () => {
    const result = parse('# Demo', 'Voice: George', '', '## Other', 'Model: m1');
    expect(result.voice).toBeUndefined();
    expect(result.model).toBeUndefined();
    expect(result.problems).toEqual([
      { line: 2, message: 'Voice: line outside Setup' },
      { line: 5, message: 'Model: line outside Setup' },
    ]);
  });

  it('closes Setup at a heading of the same or higher level', () => {
    const result = parse('## Setup', '### Detail', 'Voice: George', '## Demo', 'Model: m1');
    expect(result.voice).toBe('George');
    expect(result.model).toBeUndefined();
    expect(result.problems).toEqual([{ line: 5, message: 'Model: line outside Setup' }]);
  });

  it('closes Setup at a heading above the Setup level', () => {
    const result = parse('## Setup', 'Voice: George', '# Appendix', 'Model: m1');
    expect(result.voice).toBe('George');
    expect(result.model).toBeUndefined();
    expect(result.problems).toEqual([{ line: 4, message: 'Model: line outside Setup' }]);
  });

  it('treats labelled words in a passage as ordinary text', () => {
    const result = parse('## Setup', '> Voice: George', 'Seed it.');
    expect(result.problems).toEqual([{ line: 3, message: 'unmarked line directly under a passage' }]);
    expect(result.voice).toBeUndefined();
    expect(result.passages[0].clips[0].text).toBe('Voice: George');
  });

  it('treats a script with no Setup section as no problem', () => {
    const result = parse('# Demo', 'Just direction.', '> spoken');
    expect(result.problems).toEqual([]);
    expect(result.voice).toBeUndefined();
    expect(result.model).toBeUndefined();
  });
});

describe('parseScript holds', () => {
  it('splits a passage at a middle hold into two clips', () => {
    const result = parse('> Talk first. [hold 2s] Talk second.');
    expect(result.passages[0].clips).toEqual([
      { text: 'Talk first.', line: 1, precedingHold: 0 },
      { text: 'Talk second.', line: 1, precedingHold: 2 },
    ]);
    expect(result.passages[0].trailingHold).toBe(0);
  });

  it('makes a leading hold the first clip preceding hold', () => {
    const result = parse('> [hold 1.5s] Talk now.');
    expect(result.passages[0].clips).toEqual([{ text: 'Talk now.', line: 1, precedingHold: 1.5 }]);
  });

  it('makes a trailing hold the passage trailing hold with no empty clip', () => {
    const result = parse('> Talk now. [hold 3s]');
    expect(result.passages[0].clips).toEqual([{ text: 'Talk now.', line: 1, precedingHold: 0 }]);
    expect(result.passages[0].trailingHold).toBe(3);
  });

  it('sums consecutive holds into one pause', () => {
    const result = parse('> One. [hold 1s] [hold 2s] Two.');
    expect(result.passages[0].clips[1].precedingHold).toBe(3);
  });

  it('records the line where a later clip first text appears', () => {
    const result = parse('> First part [hold 1s]', '> second part');
    expect(result.passages[0].clips[1]).toEqual({ text: 'second part', line: 2, precedingHold: 1 });
  });

  it('turns a quote run holding only a hold into standalone holds', () => {
    const result = parse('> [hold 1s]', 'direction', '> spoken');
    expect(result.passages).toHaveLength(1);
    expect(result.standaloneHolds).toEqual([{ seconds: 1, line: 1, beforePassage: 1 }]);
  });

  it('places standalone holds by the passage they precede', () => {
    const result = parse(
      '[hold 1s]',
      '> one',
      '',
      'Wait [hold 2s] here.',
      '> two',
      '',
      '[hold 3s]',
    );
    expect(result.standaloneHolds).toEqual([
      { seconds: 1, line: 1, beforePassage: 1 },
      { seconds: 2, line: 4, beforePassage: 2 },
      { seconds: 3, line: 7, beforePassage: 3 },
    ]);
  });

  it('reports standalone holds as before passage one with no passages', () => {
    const result = parse('Nothing spoken [hold 1s] here.');
    expect(result.standaloneHolds).toEqual([{ seconds: 1, line: 1, beforePassage: 1 }]);
  });

  it('recognises a hold in a heading line', () => {
    const result = parse('## Demo [hold 1s]', '> spoken');
    expect(result.standaloneHolds).toEqual([{ seconds: 1, line: 1, beforePassage: 1 }]);
  });

  it('flags zero unit-less dot-led and capitalised hold texts', () => {
    const result = parse('[hold 0s]', '[hold 0.0s]', '[hold 2]', '[hold .5s]', '[Hold 2s]');
    expect(result.problems).toEqual([
      { line: 1, message: 'hold must be above zero' },
      { line: 2, message: 'hold must be above zero' },
      { line: 3, message: 'malformed hold' },
      { line: 4, message: 'malformed hold' },
      { line: 5, message: 'malformed hold' },
    ]);
    expect(result.standaloneHolds).toEqual([]);
  });

  it('flags holdings brackets and takes no link from them', () => {
    const result = parse('Read [holdings](data/notes.md) now.');
    expect(result.problems).toEqual([{ line: 1, message: 'malformed hold' }]);
    expect(result.links).toEqual([]);
  });

  it('flags a hold spanning two physical lines at its first line', () => {
    const result = parse('Wait [hold', '2s] then go.');
    expect(result.problems).toEqual([{ line: 1, message: 'malformed hold' }]);
  });

  it('accepts a decimal hold value above zero', () => {
    const result = parse('Wait [hold 0.5s] now.');
    expect(result.problems).toEqual([]);
    expect(result.standaloneHolds).toEqual([{ seconds: 0.5, line: 1, beforePassage: 1 }]);
  });
});

describe('parseScript Cleanup section', () => {
  it('accepts direction, commands and links in Cleanup', () => {
    const result = parse('## Demo', '> spoken', '', '## Cleanup', 'Close it with [this](data/close.md).', '```', '> not spoken', '```');
    expect(result.problems).toEqual([]);
    expect(result.passages).toHaveLength(1);
    expect(result.links).toEqual([{ destination: 'data/close.md', line: 5 }]);
  });

  it('flags a spoken passage and a hold in Cleanup, including under a deeper heading', () => {
    const result = parse('> spoken', '', '## CLEANUP', '[hold 1s]', '### Branches', '> also spoken');
    expect(result.problems).toEqual([
      { line: 4, message: 'hold in Cleanup' },
      { line: 6, message: 'spoken passage in Cleanup' },
    ]);
  });

  it('closes Cleanup at a heading of the same or higher level', () => {
    expect(parse('## Cleanup', 'Close it.', '## Demo', '> spoken', '', '[hold 1s]').problems).toEqual([]);
    expect(parse('## Cleanup', 'Close it.', '# Demo', '> spoken').problems).toEqual([]);
  });

  it('flags a Voice line in Cleanup as outside Setup', () => {
    const result = parse('## Setup', 'Seed it.', '## Cleanup', 'Voice: George');
    expect(result.voice).toBeUndefined();
    expect(result.problems).toEqual([{ line: 4, message: 'Voice: line outside Setup' }]);
  });
});

describe('parseScript links', () => {
  it('collects links from Setup direction and passages with lines', () => {
    const result = parse(
      '## Setup',
      'Seed [a](data/a.md).',
      'Direction [b](data/b.md).',
      '> Say [c](data/c.md) now.',
    );
    expect(result.links).toEqual([
      { destination: 'data/a.md', line: 2 },
      { destination: 'data/b.md', line: 3 },
      { destination: 'data/c.md', line: 4 },
    ]);
  });

  it('excludes web protocol-relative and anchor destinations', () => {
    const result = parse('[a](https://example.test/x.md) [b](mailto:a@b.test) [c](//cdn.test/x) [d](#part) [e](page.md#part)');
    expect(result.links).toEqual([{ destination: 'page.md#part', line: 1 }]);
  });

  it('returns an empty destination for the checker', () => {
    const result = parse('See [nothing]().');
    expect(result.links).toEqual([{ destination: '', line: 1 }]);
  });

  it('unwraps an angle destination and ignores a title', () => {
    const result = parse('[a](<data/my file.md>) [b](data/b.md "the title")');
    expect(result.links).toEqual([
      { destination: 'data/my file.md', line: 1 },
      { destination: 'data/b.md', line: 1 },
    ]);
  });

  it('collects image destinations as file links', () => {
    const result = parse('![map](data/map.png)');
    expect(result.links).toEqual([{ destination: 'data/map.png', line: 1 }]);
  });

  it('collects a bare destination containing balanced parentheses whole', () => {
    const result = parse('[x](data/a(1).md)');
    expect(result.links).toEqual([{ destination: 'data/a(1).md', line: 1 }]);
    expect(result.problems).toEqual([]);
  });

  it('collects nested balanced parentheses and resumes after the outer close', () => {
    const result = parse('> See [x](data/a(b(c)d).md) then [y](data/b.md).');
    expect(result.passages[0].clips[0].text).toBe('See x then y.');
    expect(result.links).toEqual([
      { destination: 'data/a(b(c)d).md', line: 1 },
      { destination: 'data/b.md', line: 1 },
    ]);
  });

  it('collects a balanced bare destination followed by a title', () => {
    const result = parse('[x](data/a(1).md "the title")');
    expect(result.links).toEqual([{ destination: 'data/a(1).md', line: 1 }]);
  });

  it('does not let an escaped parenthesis end a bare destination', () => {
    const result = parse(String.raw`[x](data/a\(1\).md) [y](data/b.md)`);
    expect(result.links).toEqual([
      { destination: 'data/a(1).md', line: 1 },
      { destination: 'data/b.md', line: 1 },
    ]);
  });

  it('resolves escaped parentheses in an angle destination', () => {
    const result = parse(String.raw`[x](<data/a\(1\).md>)`);
    expect(result.links).toEqual([{ destination: 'data/a(1).md', line: 1 }]);
  });

  it('resolves an escaped > in an angle destination without truncating it', () => {
    const result = parse(String.raw`[x](<data/a\>b.md>) [y](data/b.md)`);
    expect(result.links).toEqual([
      { destination: 'data/a>b.md', line: 1 },
      { destination: 'data/b.md', line: 1 },
    ]);
    expect(result.problems).toEqual([]);
  });

  it('resolves destination escapes in a single pass', () => {
    const result = parse(String.raw`[x](data/a\\b\(1\).md) [y](data/a\b.md) [z](data/c\\(x)).md)`);
    expect(result.links).toEqual([
      { destination: String.raw`data/a\b(1).md`, line: 1 },
      { destination: String.raw`data/a\b.md`, line: 1 },
      { destination: String.raw`data/c\(x)`, line: 1 },
    ]);
  });

  it('unwraps an angle destination containing parentheses whole', () => {
    const result = parse('[a](<data/a).md>) [b](<data/b(1).md>)');
    expect(result.links).toEqual([
      { destination: 'data/a).md', line: 1 },
      { destination: 'data/b(1).md', line: 1 },
    ]);
  });

  it('collects no link for a bare destination with unbalanced parentheses', () => {
    const result = parse('[x](data/a(1.md)');
    expect(result.links).toEqual([]);
    expect(result.problems).toEqual([]);
  });
});
