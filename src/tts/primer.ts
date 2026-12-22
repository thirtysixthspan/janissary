import { commandExample } from '../acp/command-example.js';

export const TTS_PRIMER_INTRO =
  'To turn text into speech, put exactly one command inside a final fenced block whose info string is exactly `janissary`. Write the command without a `janissary` prefix; prose may follow the block.';

export const TTS_TEXT_PRIMER_LINE =
  'tts text <text> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>]';

export const TTS_FILE_PRIMER_LINE =
  'tts file <path> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>]';

export const TTS_PRIMER_RESULT =
  'The command writes an audio file and answers with one line: `Wrote <path> (<seconds> s).`';

export const TTS_TEXT_EXAMPLE = commandExample('tts text Welcome to the demo. --output narration/intro.wav');

export const TTS_FILE_EXAMPLE = commandExample('tts file notes/intro.txt --output narration/intro.wav');
