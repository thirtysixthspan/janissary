import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';

export type Terminal = {
  input: Readable & { isTTY?: boolean };
  output: Writable;
};

// Without a terminal there is nobody to ask, and an input that has ended can never answer.
export function canAsk({ input }: Terminal): boolean {
  return Boolean(input.isTTY) && !input.readableEnded;
}

// Ask a yes-or-no question whose default is no. When nobody can answer, the answer is no and nothing
// is printed.
export function confirm(question: string, terminal: Terminal): Promise<boolean> {
  if (!canAsk(terminal)) return Promise.resolve(false);
  const { input, output } = terminal;
  return new Promise((resolve) => {
    // `terminal: false` keeps the tty out of raw mode, so Ctrl+C still interrupts the process.
    const lines = createInterface({ input, output, terminal: false });
    let answer: string | undefined;
    lines.once('line', (line) => {
      answer = line;
      lines.close();
    });
    lines.once('close', () => {
      if (answer === undefined) output.write('\n');
      resolve(/^y(?:es)?$/iu.test(answer?.trim() ?? ''));
    });
    output.write(`${question} [y/N] `);
  });
}
