import type { Command } from './types.js';
import { appendCommandOutput } from '../command/append.js';
import { isTtsCommandLine } from '../tts/command.js';
import { runTtsInTab } from '../tts/tab-tts.js';

export const command: Command = {
  name: 'tts',
  match: isTtsCommandLine,
  samples: [
    'tts',
    'tts text Welcome to Janissary.',
    'tts file notes/intro.txt --output narration/intro.mp3',
  ],
  run: async (command_, tab, managers, invocation) => {
    const output = await runTtsInTab(managers, tab.label, command_, { caller: 'user' });
    appendCommandOutput(managers, tab.label, { input: command_, output }, invocation);
  },
};
