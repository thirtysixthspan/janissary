export const PLAY_USAGE = 'Usage: play <file>.';

// The leading `play` keyword is stripped and the rest is the target verbatim, because a path may hold
// a space. One form: `play` takes a file and decides what plays it from its extension, so there is no
// second reading of the same words to rule out.
export function parsePlay(command: string): { target: string } | { error: string } {
  const target = command.replace(/^play\b\s*/iu, '').trim();
  return target ? { target } : { error: PLAY_USAGE };
}
