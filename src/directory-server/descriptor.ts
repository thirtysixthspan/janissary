import { close, createReadStream, fstat, read, type ReadStreamOptions } from 'node:fs';
import { promisify } from 'node:util';

const closeFd = promisify(close);
const statFd = promisify(fstat);
const readFd = promisify(read);

export function directoryFileDescriptor(fd: number) {
  return {
    close: () => closeFd(fd),
    stat: () => statFd(fd),
    read: (buffer: Buffer, offset: number, length: number, position: number) =>
      readFd(fd, buffer, offset, length, position),
    createReadStream(options: Pick<ReadStreamOptions, 'start' | 'end' | 'autoClose'>) {
      return createReadStream('', {
        ...options, fd, autoClose: false,
        // Stream destruction waits for reads but leaves closing to the descriptor owner.
        fs: { read, close: (_fd, done) => done(null) },
      });
    },
  };
}
