import { describe, expect, it } from 'vitest';
import { MEMORY_PRIMER, MEMORY_USAGE, memoryPrimer } from './command.js';
import { AGENT_MEMORY_FORMS, memoryUsage, PEOPLE_MEMORY_FORMS } from './forms.js';

const primerSyntaxLines = (primer: string) => primer.split('\n').filter((line) => /^ {2}memory /.test(line));
const usageSyntaxLines = (usage: string) => usage.split('\n').map((line) => line.replace(/^(Usage: | {7})/, ''));

describe('memory forms table', () => {
  it('builds the usage text from every form, the people-only open form last', () => {
    const syntax = [...AGENT_MEMORY_FORMS, ...PEOPLE_MEMORY_FORMS].map((form) => form.syntax);
    expect(usageSyntaxLines(MEMORY_USAGE)).toEqual(syntax);
    expect(syntax.at(-1)).toBe('memory open <memory-id>');
    expect(PEOPLE_MEMORY_FORMS.map((form) => form.name)).toEqual(['open']);
  });

  it('puts the usage lead on the first line and aligned indent on the rest', () => {
    const lines = memoryUsage([{ syntax: 'a' }, { syntax: 'b' }, { syntax: 'c' }]).split('\n');
    expect(lines).toEqual(['Usage: a', '       b', '       c']);
  });

  it('derives every syntax line of the full-grant primer from a line of the usage text', () => {
    const usage = usageSyntaxLines(MEMORY_USAGE);
    const primer = primerSyntaxLines(MEMORY_PRIMER).map((line) => line.slice(2));
    expect(primer).toHaveLength(7);
    for (const line of primer) expect(usage).toContain(line);
    expect(primer).toEqual(AGENT_MEMORY_FORMS.map((form) => form.syntax));
    expect(usage.filter((line) => !primer.includes(line))).toEqual(['memory open <memory-id>']);
  });

  it('derives the export syntax line from the form table', () => {
    const syntax = 'memory export <memory-id> [[--] "<query>"]';
    expect(AGENT_MEMORY_FORMS.find((form) => form.name === 'export')?.syntax).toBe(syntax);
    expect(usageSyntaxLines(MEMORY_USAGE)).toContain(syntax);
    expect(primerSyntaxLines(MEMORY_PRIMER).map((line) => line.slice(2))).toContain(syntax);
  });

  it('derives the syntax lines of a partial grant from the same entries', () => {
    const usage = usageSyntaxLines(MEMORY_USAGE);
    const primer = primerSyntaxLines(memoryPrimer(['memory get', 'memory remove'])).map((line) => line.slice(2));
    expect(primer).toEqual(['memory get <memory-id> <n>', 'memory remove <memory-id> <n>']);
    for (const line of primer) expect(usage).toContain(line);
  });
});
