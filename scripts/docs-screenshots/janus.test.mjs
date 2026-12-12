import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { spawnJanus, stderrTail, withStderrTail } from './janus.mjs';

// A fake app entry: `serverCommand` picks `dist/main.js` when it exists, so the fixture server
// is a script at that path which speaks only what `spawnJanus` listens for — stderr lines, the
// URL marker on stdout, an exit. It exits by itself (a short timer lets the pipe flush first),
// so no test here signals a real process.
const cleanups = [];
afterEach(() => {
  const pending = [...cleanups];
  cleanups.length = 0;
  for (const directory of pending) rmSync(directory, { recursive: true, force: true });
});

async function rejectionMessage(promise) {
  try {
    await promise;
  } catch (error) {
    return error.message;
  }
  throw new Error('expected the promise to reject, but it resolved');
}

function fakeServer(source) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'janus-spawn-test-'));
  cleanups.push(root);
  const dist = path.join(root, 'repo', 'dist');
  mkdirSync(dist, { recursive: true });
  writeFileSync(path.join(dist, 'main.js'), source);
  const scratch = {
    work: path.join(root, 'work'),
    home: path.join(root, 'home'),
  };
  mkdirSync(scratch.work, { recursive: true });
  mkdirSync(scratch.home, { recursive: true });
  return { repoRoot: path.join(root, 'repo'), scratch };
}

const writeLines = (stream, lines) =>
  lines.map((line) => `process.${stream}.write(${JSON.stringify(`${line}\n`)});`).join('\n');

describe('stderrTail', () => {
  it('keeps only the last lines and drops trailing blank lines', () => {
    const lines = Array.from({ length: 30 }, (_, index) => `line ${index + 1}`);
    expect(stderrTail(`${lines.join('\n')}\n\n`)).toBe(lines.slice(-20).join('\n'));
  });

  it('is empty for empty or whitespace-only stderr', () => {
    expect(stderrTail('')).toBe('');
    expect(stderrTail('\n\n')).toBe('');
  });
});

describe('withStderrTail', () => {
  it('leaves the message unchanged when janus wrote nothing to stderr', () => {
    expect(withStderrTail('janus exited (code 1)', '')).toBe('janus exited (code 1)');
  });

  it('appends the stderr tail to the message', () => {
    expect(withStderrTail('janus exited (code 1)', 'boom\nEPERM\n'))
      .toBe('janus exited (code 1)\nboom\nEPERM');
  });
});

describe('spawnJanus', () => {
  it('reports what janus wrote to stderr when it exits before printing its URL', async () => {
    const lines = Array.from({ length: 30 }, (_, index) => `stderr line ${index + 1}`);
    lines[29] = "Error: EPERM: operation not permitted, open '/install/dist/main.js'";
    const source = `${writeLines('stderr', lines)}\nsetTimeout(() => process.exit(1), 50);`;
    const { repoRoot, scratch } = fakeServer(source);

    const { url } = spawnJanus(repoRoot, scratch);

    const message = await rejectionMessage(url);
    expect(message).toContain('janus exited before printing its URL (code 1)');
    expect(message).toContain('EPERM');
    expect(message).toContain('stderr line 11');
    expect(message).not.toContain('\nstderr line 10\n');
  });

  it('keeps stderr lines separate when they arrive in separate chunks', async () => {
    const lines = Array.from({ length: 30 }, (_, index) => `stderr line ${index + 1}`);
    lines[29] = "Error: EPERM: operation not permitted, open '/install/dist/main.js'";
    // One write every 10ms, so the parent receives the lines in separate chunks instead of
    // one coalesced chunk. A chunk that ends at a newline must not join the next chunk's
    // first line onto the previous line when the retained tail is bounded.
    const writes = lines
      .map((line, index) => `setTimeout(() => process.stderr.write(${JSON.stringify(`${line}\n`)}), ${index * 10});`)
      .join('\n');
    const source = `${writes}\nsetTimeout(() => process.exit(1), 400);`;
    const { repoRoot, scratch } = fakeServer(source);

    const { url } = spawnJanus(repoRoot, scratch);

    const message = await rejectionMessage(url);
    expect(message).toContain('EPERM');
    expect(message).toContain('\nstderr line 11\n');
    expect(message).toContain('\nstderr line 22\n');
    expect(message).not.toContain('\nstderr line 10\n');
  });

  it('resolves the printed URL and does not report the later exit', async () => {
    const source = [
      writeLines('stdout', ['__JANUS_URL__ http://127.0.0.1:41234/?token=test']),
      'setTimeout(() => process.exit(0), 50);',
    ].join('\n');
    const { repoRoot, scratch } = fakeServer(source);

    const { child, url } = spawnJanus(repoRoot, scratch);
    const exited = new Promise((resolve) => child.once('exit', resolve));

    await expect(url).resolves.toBe('http://127.0.0.1:41234/?token=test');
    await exited;
  });
});
