import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { Writable } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { quietStatusLine, runCheck } from './check-process.mjs';

const roots = [];

function scratchRoot() {
  mkdirSync('temp', { recursive: true });
  const root = mkdtempSync(path.join('temp', 'check-process-'));
  roots.push(root);
  return root;
}

afterEach(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
  roots.length = 0;
});

const FIRST = String.raw`process.stdout.write('out-first\n');process.stderr.write('err-first\n');`;
const FINAL = String.raw`process.stdout.write('out-final\n');process.stderr.write('err-final\n');`;

function childScript(exitCode, interrupted = false) {
  if (interrupted) return `${FIRST}setTimeout(()=>process.kill(process.pid,'SIGINT'),20);`;
  return `${FIRST}setTimeout(()=>{${FINAL}process.exit(${exitCode});},20);`;
}

function check(script, overrides = {}) {
  return {
    name: 'probe',
    executable: process.execPath,
    args: ['-e', script],
    display: 'node -e probe',
    ...overrides,
  };
}

function logIn(root) {
  const [directory] = readdirSync(root);
  const log = path.join(root, directory, 'output.log');
  return { log, text: readFileSync(log, 'utf8') };
}

describe('runCheck quiet mode', () => {
  it('retains a complete unique log for concurrent success and failure without printing child output', async () => {
    const passRoot = scratchRoot();
    const failRoot = scratchRoot();
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const [pass, fail] = await Promise.all([
        runCheck(check(childScript(0), { name: 'pass-probe', display: 'pass probe', logRoot: passRoot }), Date.now(), 'quiet'),
        runCheck(check(childScript(4), { name: 'fail-probe', display: 'fail probe', logRoot: failRoot }), Date.now(), 'quiet'),
      ]);
      expect(logSpy).not.toHaveBeenCalled();
      expect(pass.status).toBe('pass');
      expect(pass.cause).toBeNull();
      expect(pass.log).toBeUndefined();
      expect(fail.status).toBe('fail');
      expect(fail.cause).toBe('exit 4');
      const passLog = logIn(passRoot);
      const failLog = logIn(failRoot);
      expect(passLog.log).not.toBe(failLog.log);
      expect(fail.log).toBe(failLog.log);
      for (const text of [passLog.text, failLog.text]) {
        expect(text).toContain('out-first');
        expect(text).toContain('err-first');
        expect(text).toContain('out-final');
        expect(text).toContain('err-final');
      }
    } finally {
      logSpy.mockRestore();
    }
  });

  it('reports an open failure and starts no child when the log cannot be created', async () => {
    const root = scratchRoot();
    const blocked = path.join(root, 'blocked');
    writeFileSync(blocked, 'x');
    const marker = path.join(root, 'spawned');
    const result = await runCheck(check(
      `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'x')`,
      { name: 'no-spawn', display: 'no spawn', logRoot: path.join(blocked, 'nested') },
    ), Date.now(), 'quiet');
    expect(result.status).toBe('fail');
    expect(result.cause).toContain('could not open log (');
    expect(result.log).toBeUndefined();
    expect(existsSync(marker)).toBe(false);
  });

  it('fails the check with a capture cause when the log writer errors mid-run', async () => {
    const root = scratchRoot();
    let writes = 0;
    const writer = new Writable({
      write(_chunk, _encoding, callback) {
        writes += 1;
        callback(writes === 1 ? null : new Error('disk full'));
      },
    });
    const result = await runCheck(check(childScript(0), {
      name: 'write-fail', display: 'write fail', logRoot: root, writer,
    }), Date.now(), 'quiet');
    expect(result.status).toBe('fail');
    expect(result.cause).toBe('could not write log (disk full)');
    expect(result.log).toBeTruthy();
    expect(existsSync(result.log)).toBe(true);
    expect(writes).toBeGreaterThan(1);
  });

  it('keeps partial output and reports exit SIGINT when a child is interrupted', async () => {
    const root = scratchRoot();
    const result = await runCheck(check(childScript(0, true), {
      name: 'interrupted', display: 'interrupted', logRoot: root,
    }), Date.now(), 'quiet');
    expect(result.status).toBe('fail');
    expect(result.cause).toBe('exit SIGINT');
    const log = logIn(root);
    expect(result.log).toBe(log.log);
    expect(log.text).toContain('out-first');
    expect(log.text).toContain('err-first');
    expect(log.text).not.toContain('out-final');
  });
});

describe('runCheck detailed mode', () => {
  it('returns captured output and prints nothing itself', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const result = await runCheck(check(childScript(3)), Date.now(), 'detailed');
      expect(result.status).toBe('fail');
      expect(result.cause).toBe('exit 3');
      expect(result.output).toContain('out-final');
      expect(result.output).toContain('err-final');
      expect(result.log).toBeUndefined();
      expect(logSpy).not.toHaveBeenCalled();
    } finally {
      logSpy.mockRestore();
    }
  });
});

describe('quietStatusLine', () => {
  it('renders a pass line with no log path', () => {
    expect(quietStatusLine({ name: 'lint', status: 'pass', cause: null, time: 812 }))
      .toBe('lint ✓ (812ms)');
  });

  it('renders a failure line with its cause and retained log', () => {
    expect(quietStatusLine({ name: 'lint', status: 'fail', cause: 'exit 2', time: 4210, log: '/tmp/log' }))
      .toBe('lint ✗ (4210ms) exit 2 · log: /tmp/log');
  });

  it('renders a failure line without a log suffix when no log was retained', () => {
    expect(quietStatusLine({ name: 'lint', status: 'fail', cause: 'could not open log (EACCES)', time: 7 }))
      .toBe('lint ✗ (7ms) could not open log (EACCES)');
  });

  it('renders a skipped line without timing or log', () => {
    expect(quietStatusLine({ name: 'test:web', status: 'skipped', cause: null, time: 0, log: '/tmp/log' }))
      .toBe('test:web - skipped');
  });
});
