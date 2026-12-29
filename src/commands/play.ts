import type { Command } from './types.js';
import { runDelegated } from './delegated.js';
import { runPlay } from '../play/run.js';

export const command: Command = {
  name: 'play',
  match: (command_) => /^play\b/iu.test(command_),
  samples: ['play', 'play devbox.cast'],
  run: (command_, tab, managers, invocation) => {
    runDelegated(command_, tab.label, managers, (input) => runPlay(managers, input, tab.label), invocation);
  },
};
