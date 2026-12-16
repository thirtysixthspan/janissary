import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync, existsSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import { ActivityLogger } from './logger.js';
import { messageBus } from '../bus.js';
import * as config from '../config.js';
import { getDateStr, getTimeStr as getTimeString } from '../datetime.js';
import type { LogEntry, Tab } from '../tab/types.js';

const makeTab = (label: string, log: LogEntry[] = []): Readonly<Tab> =>
  ({ label, log }) as Readonly<Tab>;

const defaultEntry: LogEntry = { input: 'cmd', output: 'out' };
const appendedEvent = (label = 'janus', entry: LogEntry = defaultEntry) => ({
  type: 'entry:appended' as const,
  tabLabel: label,
  entry,
  tab: makeTab(label, [entry]),
});

// `logDir` is module state with no reset, so the guard below can only be observed before anything
// configures it. Vitest runs a file's blocks in declaration order, which is what makes that true.
describe('ActivityLogger before a directory is configured', () => {
  it('writes nothing, rather than resolving the path against the working directory', () => {
    const empty = mkdtempSync(path.join(tmpdir(), 'logger-unset-'));
    const previous = process.cwd();
    process.chdir(empty);
    try {
      expect(ActivityLogger.logDir).toBe('');
      expect(() => ActivityLogger.append({ timestamp: '00:00:00.000', agent: 'janus', text: 'hello' }))
        .not.toThrow();
    } finally {
      process.chdir(previous);
    }
    expect(readdirSync(empty)).toEqual([]);
    rmSync(empty, { recursive: true, force: true });
  });
});

describe('logger I/O', () => {
  let tmpDir: string;
  let loggers: ActivityLogger[];

  beforeEach(() => {
    tmpDir = mkdtempSync(path.join(tmpdir(), 'logger-test-'));
    loggers = [];
  });

  afterEach(() => {
    for (const logger of loggers) logger.unsubscribe();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  const createLogger = (): ActivityLogger => {
    const logger = new ActivityLogger(tmpDir);
    loggers.push(logger);
    return logger;
  };

  it('creates no directory until the first entry is written', () => {
    createLogger();
    expect(existsSync(path.join(tmpDir, '.janissary', 'logs', 'activity'))).toBe(false);
    ActivityLogger.append({ timestamp: '22:55:20.690', agent: 'janus', text: 'hello' });
    expect(existsSync(path.join(tmpDir, '.janissary', 'logs', 'activity'))).toBe(true);
  });

  it('logDir returns the log directory path', () => {
    createLogger();
    expect(ActivityLogger.logDir).toBe(path.join(tmpDir, '.janissary', 'logs', 'activity'));
  });

  it('appends a JSON line to today\'s log file', () => {
    createLogger();
    ActivityLogger.append({ timestamp: '22:55:20.690', agent: 'janus', text: 'hello' });
    ActivityLogger.append({ timestamp: '22:55:21.123', agent: 'bilal', text: 'world' });

    const logPath = path.join(tmpDir, '.janissary', 'logs', 'activity', `${getDateStr()}.json`);
    expect(existsSync(logPath)).toBe(true);
    const lines = readFileSync(logPath, 'utf8').trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0])).toEqual({ timestamp: '22:55:20.690', agent: 'janus', text: 'hello' });
    expect(JSON.parse(lines[1])).toEqual({ timestamp: '22:55:21.123', agent: 'bilal', text: 'world' });
  });

  it('writes nothing under .janissary/log', () => {
    createLogger();
    ActivityLogger.append({ timestamp: '22:55:20.690', agent: 'janus', text: 'hello' });

    expect(existsSync(path.join(tmpDir, '.janissary', 'log'))).toBe(false);
  });

  it('appends to an existing log file', () => {
    createLogger();
    ActivityLogger.append({ timestamp: '22:55:20.690', agent: 'janus', text: 'first' });
    ActivityLogger.append({ timestamp: '22:55:21.000', agent: 'janus', text: 'second' });

    const logPath = path.join(tmpDir, '.janissary', 'logs', 'activity', `${getDateStr()}.json`);
    const lines = readFileSync(logPath, 'utf8').trim().split('\n');
    expect(lines).toHaveLength(2);
  });

  it('writes valid JSON on each line', () => {
    createLogger();
    ActivityLogger.append({ timestamp: '22:55:20.690', agent: 'janus', text: 'line1' });
    ActivityLogger.append({ timestamp: '22:55:21.000', agent: 'bilal', text: 'line2' });

    const logPath = path.join(tmpDir, '.janissary', 'logs', 'activity', `${getDateStr()}.json`);
    const content = readFileSync(logPath, 'utf8').trim();
    for (const line of content.split('\n')) {
      expect(() => JSON.parse(line)).not.toThrow();
    }
  });

  it('handles empty text', () => {
    createLogger();
    ActivityLogger.append({ timestamp: '22:55:20.690', agent: 'janus', text: '' });

    const logPath = path.join(tmpDir, '.janissary', 'logs', 'activity', `${getDateStr()}.json`);
    const lines = readFileSync(logPath, 'utf8').trim().split('\n');
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]).text).toBe('');
  });

  it('handles special characters in text', () => {
    createLogger();
    const text = 'line1\nline2\twith\ttabs\u{2603}';
    ActivityLogger.append({ timestamp: '22:55:20.690', agent: 'janus', text });

    const logPath = path.join(tmpDir, '.janissary', 'logs', 'activity', `${getDateStr()}.json`);
    const lines = readFileSync(logPath, 'utf8').trim().split('\n');
    expect(JSON.parse(lines[0]).text).toBe(text);
  });

  it('getTimeStr returns HH:MM:SS.mmm format', () => {
    const ts = getTimeString();
    expect(ts).toMatch(/^\d{2}:\d{2}:\d{2}\.\d{3}$/);
  });
});

describe('ActivityLogger', () => {
  let tmpDir: string;
  let loggers: ActivityLogger[];

  beforeEach(() => {
    tmpDir = mkdtempSync(path.join(tmpdir(), 'logger-bus-test-'));
    loggers = [];
    messageBus.clear();
  });

  afterEach(() => {
    for (const logger of loggers) logger.unsubscribe();
    messageBus.clear();
    vi.restoreAllMocks();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  const createLogger = (): ActivityLogger => {
    const logger = new ActivityLogger(tmpDir);
    loggers.push(logger);
    return logger;
  };

  it('constructs without error', () => {
    expect(createLogger).not.toThrow();
  });

  it('does not throw on entry:appended', () => {
    createLogger();
    const stderrWrite = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    expect(() => messageBus.emit('transcript', appendedEvent())).not.toThrow();
    expect(stderrWrite).not.toHaveBeenCalled();
  });

  it('does not throw for other event types', () => {
    createLogger();
    const stderrWrite = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    expect(() => messageBus.emit('transcript', { type: 'tab:cleared', tabLabel: 'janus' })).not.toThrow();
    expect(() => messageBus.emit('transcript', { type: 'tab:removed', tabLabel: 'janus' })).not.toThrow();
    expect(stderrWrite).not.toHaveBeenCalled();
  });

  it('unsubscribe: no error after detach', () => {
    const logger = createLogger();
    logger.unsubscribe();
    expect(() => messageBus.emit('transcript', appendedEvent())).not.toThrow();
  });

  it('writes no entry and creates no directory when logEnabled is false', () => {
    const defaults = config.getConfig();
    vi.spyOn(config, 'getConfig').mockReturnValue({ ...defaults, logEnabled: false });
    createLogger();
    ActivityLogger.append({ timestamp: '22:55:20.690', agent: 'janus', text: 'hello' });

    expect(existsSync(path.join(tmpDir, '.janissary', 'logs', 'activity'))).toBe(false);
  });

  it('still delivers entries to other subscribers when logEnabled is false', () => {
    const defaults = config.getConfig();
    vi.spyOn(config, 'getConfig').mockReturnValue({ ...defaults, logEnabled: false });
    createLogger();
    const listener = vi.fn();
    const sub = messageBus.on('transcript', 'entry:appended', listener);
    try {
      const failures = messageBus.emit('transcript', appendedEvent());
      expect(listener).toHaveBeenCalledOnce();
      expect(failures).toEqual([]);
    } finally {
      sub.unsubscribe();
    }
  });

  it('prints one stderr line and stops writing after a failed write', () => {
    const regularFile = path.join(tmpDir, 'not-a-directory');
    writeFileSync(regularFile, 'x');
    const logger = new ActivityLogger(regularFile);
    loggers.push(logger);
    const stderrWrite = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    ActivityLogger.append({ timestamp: '22:55:20.690', agent: 'janus', text: 'hello' });
    ActivityLogger.append({ timestamp: '22:55:21.000', agent: 'janus', text: 'again' });

    const lines = stderrWrite.mock.calls.map(([chunk]) => String(chunk));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^activity log: write failed, not logging for the rest of this run: .+\n$/);
    expect(lines[0].endsWith('\n')).toBe(true);
    expect(lines.some((line) => line.includes('message bus:'))).toBe(false);
  });

  it.each(['.janissary', '.janissary/logs', '.janissary/logs/activity'])(
    'refuses a directory link at %s', (relativePath) => {
      const directory = path.join(tmpDir, relativePath);
      const fixture = path.join(tmpDir, 'fixture');
      mkdirSync(path.dirname(directory), { recursive: true });
      mkdirSync(fixture);
      symlinkSync(fixture, directory, 'dir');
      createLogger();
      const stderrWrite = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

      ActivityLogger.append({ timestamp: '22:55:20.690', agent: 'janus', text: 'hello' });

      expect(readdirSync(fixture)).toEqual([]);
      expect(stderrWrite).toHaveBeenCalledOnce();
    },
  );

  it('refuses a linked daily file and skips later writes after the link is removed', () => {
    createLogger();
    const fixture = path.join(tmpDir, 'fixture.json');
    const logPath = path.join(ActivityLogger.logDir, `${getDateStr()}.json`);
    mkdirSync(ActivityLogger.logDir, { recursive: true });
    writeFileSync(fixture, 'keep this');
    symlinkSync(fixture, logPath);
    const stderrWrite = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    ActivityLogger.append({ timestamp: '22:55:20.690', agent: 'janus', text: 'hello' });
    rmSync(logPath);
    ActivityLogger.append({ timestamp: '22:55:21.000', agent: 'janus', text: 'again' });

    expect(readFileSync(fixture, 'utf8')).toBe('keep this');
    expect(existsSync(logPath)).toBe(false);
    expect(stderrWrite).toHaveBeenCalledOnce();
  });

  it('refuses a directory in place of a daily log file', () => {
    createLogger();
    const logPath = path.join(ActivityLogger.logDir, `${getDateStr()}.json`);
    mkdirSync(logPath, { recursive: true });
    const stderrWrite = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    ActivityLogger.append({ timestamp: '22:55:20.690', agent: 'janus', text: 'hello' });

    expect(readdirSync(logPath)).toEqual([]);
    expect(stderrWrite).toHaveBeenCalledOnce();
  });
});
