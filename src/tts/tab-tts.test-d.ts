import type { Managers } from '../managers.js';
import { runTtsInTab } from './tab-tts.js';
import type { TtsTabOptions } from './tab-tts.js';

// Never called: every call below must stay a type error, and @ts-expect-error pins that.
function callWithoutCallerKind(managers: Managers): void {
  // @ts-expect-error A caller must state whether it is a user or an agent.
  void runTtsInTab(managers, 'janus', 'tts text Hi');
  // @ts-expect-error A signal alone does not state the caller kind.
  void runTtsInTab(managers, 'janus', 'tts text Hi', { signal: new AbortController().signal });
  // @ts-expect-error The old optional agent flag is not a caller kind.
  void runTtsInTab(managers, 'janus', 'tts text Hi --play', { agent: true });
}
void callWithoutCallerKind;

// @ts-expect-error The caller kind is either user or agent.
const unknownCaller: TtsTabOptions = { caller: 'plugin' };
void unknownCaller;
