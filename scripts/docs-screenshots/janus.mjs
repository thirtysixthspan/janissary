// Spawns the app server under capture conditions: cwd in the scratch work directory, HOME in
// the scratch home directory, no app window. The server entry is launched directly (not via
// bin/janus.mjs, whose spawnSync child would outlive a kill of the launcher). The printed
// `__JANUS_URL__ <url>` line carries the session token, so capture connects without guessing.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const URL_MARKER = '__JANUS_URL__ ';
const URL_TIMEOUT_MS = 20_000;
// How much of janissary's stderr a failed start reports. A startup crash (a refused port, an
// unreadable entry point) explains itself on stderr and nowhere else; keeping only the tail
// bounds both the retained buffer and the message a whole run would otherwise drown in.
const STDERR_TAIL_LINES = 20;

// The last lines of a stderr capture, trailing blank lines dropped. Applied when a failure
// message is built, not per chunk: trimming a chunk's trailing newline would merge lines
// across chunk boundaries.
export function stderrTail(text) {
  const trimmed = text.trimEnd();
  if (!trimmed) return '';
  return trimmed.split('\n').slice(-STDERR_TAIL_LINES).join('\n');
}

export function withStderrTail(message, stderrText) {
  const tail = stderrTail(stderrText);
  return tail ? `${message}\n${tail}` : message;
}

function serverCommand(repoRoot) {
  const compiled = path.join(repoRoot, 'dist', 'main.js');
  if (existsSync(compiled)) return [compiled];
  return [path.join(repoRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'), path.join(repoRoot, 'src', 'main.ts')];
}

export function spawnJanus(repoRoot, scratch) {
  const child = spawn(process.execPath, [...serverCommand(repoRoot), '--no-open'], {
    cwd: scratch.work,
    env: { ...process.env, HOME: scratch.home },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const url = new Promise((resolve, reject) => {
    let buffered = '';
    let stderr = '';
    const timer = setTimeout(
      () => reject(new Error(withStderrTail(`no URL from janus within ${URL_TIMEOUT_MS}ms`, stderr))),
      URL_TIMEOUT_MS,
    );
    child.stdout.on('data', (chunk) => {
      buffered += String(chunk);
      const line = buffered.split('\n').find((candidate) => candidate.startsWith(URL_MARKER));
      if (line !== undefined) {
        clearTimeout(timer);
        resolve(line.slice(URL_MARKER.length).trim());
      }
    });
    // Retained (bounded to the tail) instead of discarded: when janus exits before printing
    // its URL, that stderr is the only account of why — the exit code alone sent a capture
    // failure hunting through ports and locks for an EPERM it never named.
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
      // Retention must stay lossless across chunk boundaries: applying stderrTail here would
      // trim the trailing newline of a chunk that ends at one, so the next chunk's first line
      // would join onto the previous line. Splitting and rejoining on '\n' preserves every
      // character; the last element is the partial line (or '' after a final newline), so
      // keeping the last STDERR_TAIL_LINES elements plus that one bounds the buffer without
      // merging lines. withStderrTail still applies the tail when the message is built.
      const lines = stderr.split('\n');
      if (lines.length > STDERR_TAIL_LINES + 1) {
        stderr = lines.slice(-(STDERR_TAIL_LINES + 1)).join('\n');
      }
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(withStderrTail(`janus exited before printing its URL (code ${code})`, stderr)));
    });
  });
  return { child, url };
}

export async function killJanus(child) {
  if (child.exitCode !== null) return;
  const gone = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGTERM');
  const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
  await gone;
  clearTimeout(timer);
}
