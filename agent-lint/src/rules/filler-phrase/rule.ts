import { maskCode } from '../../markdown/mask-code.js';
import { phraseMatches } from '../../markdown/phrase-matches.js';
import { positionAt } from '../../markdown/position.js';
import type { Rule } from '../../rule.js';

const FILLER_PHRASES: readonly string[] = [
  "it's worth noting",
  'it is worth noting',
  "it's important to note",
  'it is important to note',
  "it's important to remember",
  'it is important to remember',
  'it should be noted that',
  'please note that',
  'keep in mind that',
  'it goes without saying',
  'needless to say',
  'let me be clear',
  "here's the thing",
  'as we can see',
  'in conclusion',
  'in summary',
  'to summarize',
  'to sum up',
  'as previously mentioned',
  'as mentioned above',
  'as noted above',
  'in order to',
  'for the purpose of',
  'in the event that',
  'with respect to',
  'in terms of',
  'on a regular basis',
  'at the end of the day',
  'note that',
];

export const fillerPhrase: Rule = {
  id: 'filler-phrase',
  explanation:
    'Instruction files should not contain filler phrases that add tokens without information.',
  check: (file, report) => {
    const masked = maskCode(file.text);
    for (const match of phraseMatches(masked, FILLER_PHRASES)) {
      const { line, column } = positionAt(masked, match.offset);
      report(line, column, `Filler phrase: ${match.text}`);
    }
  },
};
