import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, open } from 'node:fs/promises';
import path from 'node:path';

function outcome(code, signal) {
  if (code === 0 && signal === null) return { status: 'pass', cause: null };
  if (signal !== null) return { status: 'fail', cause: `exit ${signal}` };
  return { status: 'fail', cause: `exit ${code}` };
}

function detailedResult(check, checkOutcome, start, output) {
  return { ...check, ...checkOutcome, output, time: Date.now() - start };
}

function quietResult(check, checkOutcome, start, log, cancelled) {
  return {
    name: check.name,
    display: check.display,
    ...checkOutcome,
    ...(log && { log }),
    ...(cancelled && { cancelled: true }),
    time: Date.now() - start,
  };
}

export function quietStatusLine(result) {
  if (result.status === 'skipped') return `${result.name} - skipped`;
  if (result.status === 'pass') return `${result.name} ✓ (${result.time}ms)`;
  const log = result.log === undefined ? '' : ` · log: ${result.log}`;
  return `${result.name} ✗ (${result.time}ms) ${result.cause}${log}`;
}

function runDetailed(check, start) {
  return new Promise((resolve) => {
    const child = spawn(check.executable, check.args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let settled = false;
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      output += chunk;
    });
    child.stderr.on('data', (chunk) => {
      output += chunk;
    });
    const settle = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    child.on('error', (error) => {
      settle(detailedResult(check, { status: 'fail', cause: `could not start (${error.message})` }, start, output));
    });
    child.on('close', (code, signal) => {
      settle(detailedResult(check, outcome(code, signal), start, output));
    });
  });
}

async function reserveLog(check) {
  const root = check.logRoot ?? path.join(process.cwd(), 'temp', 'quiet-checks');
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(path.join(root, 'check-'));
  const log = path.join(directory, 'output.log');
  const handle = await open(log, 'w');
  await handle.close();
  return log;
}

function capture(check, start, log) {
  return new Promise((resolve) => {
    const writer = check.writer ?? createWriteStream(log);
    const child = spawn(check.executable, check.args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let settled = false;
    let childClosed = false;
    let childOutcome = null;
    let writeError = null;
    let writerEnded = false;
    let cancelled = false;
    const onSigint = () => {
      cancelled = true;
    };
    process.on('SIGINT', onSigint);

    const settle = () => {
      if (settled) return;
      settled = true;
      process.off('SIGINT', onSigint);
      const finalOutcome = writeError === null
        ? childOutcome
        : { status: 'fail', cause: `could not write log (${writeError.message})` };
      const exposedLog = finalOutcome.status === 'fail' ? log : null;
      resolve(quietResult(check, finalOutcome, start, exposedLog, cancelled));
    };

    const endWriter = () => {
      if (writerEnded || writer.destroyed) return;
      writerEnded = true;
      writer.end();
    };

    writer.on('error', (error) => {
      writeError = error;
      writer.destroy();
      if (childClosed) settle();
    });

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    const write = (chunk) => {
      if (writeError === null) writer.write(chunk);
    };
    child.stdout.on('data', write);
    child.stderr.on('data', write);

    child.on('error', (error) => {
      childOutcome = { status: 'fail', cause: `could not start (${error.message})` };
      endWriter();
    });

    child.on('close', (code, signal) => {
      childClosed = true;
      childOutcome ??= outcome(code, signal);
      endWriter();
      if (writeError !== null || writer.writableFinished) settle();
      else writer.once('finish', settle);
    });
  });
}

export async function runCheck(check, start, mode = 'detailed') {
  if (mode !== 'quiet') return runDetailed(check, start);
  let log;
  try {
    log = await reserveLog(check);
  } catch (error) {
    return quietResult(check, { status: 'fail', cause: `could not open log (${error.message})` }, start, null, false);
  }
  return capture(check, start, log);
}
