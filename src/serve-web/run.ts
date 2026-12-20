import { stat } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { getSystemErrorMessage } from 'node:util';
import { connectHandler, requestHandler, type Write } from './handler.js';
import { logLine, startupLine } from './log.js';

// `serve-web <directory> [<port>]`: serves the directory on `0.0.0.0`, on the port given or one the
// system assigns, printing python's startup line once listening. Every failure before that is one
// plain line and an exit status; a server error after it is logged and the server keeps serving.
// Output and exit are injected so a test can drive a run in-process.

export type RunIo = { write: Write; exit: (code: number) => void };

const USAGE = 'Usage: serve-web <directory> [<port>]\n';
const MAX_PORT = 65_535;

async function isDirectory(directory: string): Promise<boolean> {
  try {
    const stats = await stat(directory);
    return stats.isDirectory();
  } catch {
    return false;
  }
}

function errorReason(error: NodeJS.ErrnoException): string {
  const message = typeof error.errno === 'number' ? getSystemErrorMessage(error.errno) : error.message;
  return `${message} (${error.code ?? 'unknown'})`;
}

function listenFailure(port: string, error: NodeJS.ErrnoException): string {
  return `Cannot listen on port ${port}: ${errorReason(error)}.\n`;
}

// Resolves with the listening server, or with nothing once a failure has been written and the exit
// status set.
export async function run(argv: string[], io: RunIo): Promise<Server | undefined> {
  const [directory, port = '0'] = argv;
  if (argv.length === 0 || argv.length > 2 || !/^\d+$/.test(port)) {
    io.write(USAGE);
    io.exit(2);
    return undefined;
  }
  if (!await isDirectory(directory)) {
    io.write(`Cannot serve ${directory}: not a directory.\n`);
    io.exit(1);
    return undefined;
  }
  if (Number(port) > MAX_PORT) {
    io.write(`Cannot listen on port ${port}: not a port from 0 to ${MAX_PORT}.\n`);
    io.exit(1);
    return undefined;
  }
  const server = createServer(requestHandler(path.resolve(directory), io.write));
  server.on('connect', connectHandler(io.write));
  return new Promise((resolve) => {
    const onListenError = (error: NodeJS.ErrnoException) => {
      io.write(listenFailure(port, error));
      io.exit(1);
      resolve(undefined);
    };
    server.once('error', onListenError);
    server.listen(Number(port), '0.0.0.0', () => {
      server.off('error', onListenError);
      server.on('error', (error: NodeJS.ErrnoException) => {
        io.write(logLine('-', `Server error: ${errorReason(error)}`, new Date()));
      });
      io.write(startupLine((server.address() as AddressInfo).port));
      resolve(server);
    });
  });
}
