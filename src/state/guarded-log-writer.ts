import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, writeSync } from 'node:fs';

function isSafeDirectory(directory: string): boolean {
  try {
    return lstatSync(directory).isDirectory();
  } catch {
    return false;
  }
}

export class GuardedLogWriter {
  private prepared = false;
  private abandoned = false;

  constructor(private readonly directories: readonly string[], private readonly onFailure?: (error: unknown) => void) {}

  hasSafeDirectories(): boolean {
    return this.directories.every((directory) => isSafeDirectory(directory));
  }

  prepare(): void {
    if (this.prepared) return;
    for (const directory of this.directories) {
      try {
        mkdirSync(directory);
      } catch (error) {
        if (!isSafeDirectory(directory)) throw error;
      }
    }
    this.prepared = true;
  }

  append(file: string, contents: () => string): void {
    if (this.abandoned) return;
    try {
      this.prepare();
      this.write(file, contents(), constants.O_APPEND);
    } catch (error) {
      this.abandon(error);
    }
  }

  truncate(file: string): void {
    try {
      this.write(file, '', constants.O_TRUNC);
    } catch (error) {
      this.abandon(error);
    }
  }

  private abandon(error: unknown): void {
    if (this.abandoned) return;
    this.abandoned = true;
    this.onFailure?.(error);
  }

  private write(file: string, contents: string, mode: number): void {
    if (!this.hasSafeDirectories()) throw new Error('Unsafe log directory');
    const flags = constants.O_WRONLY | constants.O_CREAT | constants.O_NOFOLLOW | constants.O_NONBLOCK | mode;
    const descriptor = openSync(file, flags, 0o666);
    try {
      if (!fstatSync(descriptor).isFile()) throw new Error('Log destination is not a regular file');
      writeSync(descriptor, contents);
    } finally {
      closeSync(descriptor);
    }
  }
}
