import { WEB_SEARCH_PRIMER } from '../web/search/command.js';
import { WEB_FETCH_PRIMER } from '../web/fetch/command.js';
import {
  TTS_FILE_EXAMPLE,
  TTS_FILE_PRIMER_LINE,
  TTS_PRIMER_INTRO,
  TTS_PRIMER_RESULT,
  TTS_TEXT_EXAMPLE,
  TTS_TEXT_PRIMER_LINE,
} from '../tts/primer.js';

export function webPrimer(allowed: readonly string[]): string {
  return [
    ...(allowed.includes('web search') ? [WEB_SEARCH_PRIMER] : []),
    ...(allowed.includes('web fetch') ? [WEB_FETCH_PRIMER] : []),
  ].join('\n\n');
}

export function ttsPrimer(allowed: readonly string[]): string {
  const text = allowed.includes('tts text');
  const file = allowed.includes('tts file');
  if (!text && !file) return '';
  return [
    TTS_PRIMER_INTRO,
    ...(text ? [TTS_TEXT_PRIMER_LINE] : []),
    ...(file ? [TTS_FILE_PRIMER_LINE] : []),
    TTS_PRIMER_RESULT,
    'Example:',
    text ? TTS_TEXT_EXAMPLE : TTS_FILE_EXAMPLE,
  ].join('\n');
}
