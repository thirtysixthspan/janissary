import { firstNonBlankIndex, isListItemLine } from '../../markdown/line-normalization.js';
import { segmentBlocks } from '../../markdown/segment-blocks.js';
import type { Rule, RuleOptions } from '../../rule.js';
import { prepareSentenceLines, sentenceUnitsFromLines } from './sentence-units.js';

const DEFAULT_SENTENCE_MAX_WORDS = 100;
const DEFAULT_LIST_ITEM_MAX_WORDS = 200;
const DEFAULT_PARAGRAPH_MAX_WORDS = 400;

const ACCEPTED_OPTIONS = ['sentence_max_words', 'list_item_max_words', 'paragraph_max_words'];

function isPositiveInteger(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function numericOption(options: RuleOptions | undefined, key: string): number | undefined {
  const value = options?.[key];
  return typeof value === 'number' ? value : undefined;
}

function validateOverlongOptions(options: RuleOptions): string | undefined {
  for (const key of Object.keys(options)) {
    if (!ACCEPTED_OPTIONS.includes(key)) {
      return `unknown option "${key}"`;
    }
  }
  for (const key of ACCEPTED_OPTIONS) {
    if (options[key] !== undefined && !isPositiveInteger(options[key])) {
      return `${key} must be a positive integer`;
    }
  }
  return undefined;
}

export const overlongInstruction: Rule = {
  id: 'overlong-instruction',
  explanation: 'An instruction unit should be short enough to act on in one reading.',
  validateOptions: validateOverlongOptions,
  check: (file, report, options) => {
    const sentenceMaxWords = numericOption(options, 'sentence_max_words') ?? DEFAULT_SENTENCE_MAX_WORDS;
    const listItemMaxWords = numericOption(options, 'list_item_max_words') ?? DEFAULT_LIST_ITEM_MAX_WORDS;
    const paragraphMaxWords = numericOption(options, 'paragraph_max_words') ?? DEFAULT_PARAGRAPH_MAX_WORDS;
    const blocks = segmentBlocks(file.text, 1, { closeAtIndentedListItems: true });
    if (blocks.length === 0) {
      return;
    }
    const prepared = prepareSentenceLines(file.text);
    for (const block of blocks) {
      const firstLine = prepared.rawLines[block.firstLine - 1] ?? '';
      const isListItem = isListItemLine(firstLine.slice(firstNonBlankIndex(firstLine)));
      if (isListItem) {
        if (block.words.length > listItemMaxWords) {
          report(
            block.firstLine,
            block.firstNonBlankColumn,
            `Overlong list item: ${block.words.length} words (maximum ${listItemMaxWords})`,
          );
        }
      } else if (block.words.length > paragraphMaxWords) {
        report(
          block.firstLine,
          block.firstNonBlankColumn,
          `Overlong paragraph: ${block.words.length} words (maximum ${paragraphMaxWords})`,
        );
      }
      for (const unit of sentenceUnitsFromLines(prepared, block.firstLine)) {
        if (unit.words.length > sentenceMaxWords) {
          report(
            unit.line,
            unit.column,
            `Overlong sentence: ${unit.words.length} words (maximum ${sentenceMaxWords})`,
          );
        }
      }
    }
  },
};
