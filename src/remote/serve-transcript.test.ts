import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { appendFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { RemoteTranscriptFollow } from './serve-transcript.js';
import { claudeProjectSlug } from '../harness/transcript/claude.js';
import type { ServerFrame } from './protocol-frames.js';

// `RemoteTranscriptFollow` builds the far side's own source, so the only way to point that at a
// hermetic session record is the environment variable `os.homedir()` reads. Everything below runs
// against a temp home, never the machine's real `~/.claude`.

const POLL_MS = 2000;

let root: string;
let home: string;
let cwd: string;
let frames: ServerFrame[];
let follow: RemoteTranscriptFollow;
let previousHome: string | undefined;

function projectDirectory(): string {
  return path.join(home, '.claude', 'projects', claudeProjectSlug(cwd));
}

function writeSession(name: string, lines: string[]): string {
  const file = path.join(projectDirectory(), name);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, lines.map((line) => `${line}\n`).join(''));
  // Well after the spawn floor, which is the moment `follow` reads.
  const seconds = (Date.now() + 60_000) / 1000;
  utimesSync(file, seconds, seconds);
  return file;
}

function writeSessionIn(dir: string, name: string, lines: string[], append = false): string {
  const file = path.join(home, '.claude', 'projects', claudeProjectSlug(dir), name);
  mkdirSync(path.dirname(file), { recursive: true });
  const text = lines.map((line) => `${line}\n`).join('');
  if (append) appendFileSync(file, text);
  else writeFileSync(file, text);
  const seconds = (Date.now() + 60_000) / 1000;
  utimesSync(file, seconds, seconds);
  return file;
}

function userRecord(text: string): string {
  return JSON.stringify({ type: 'user', message: { role: 'user', content: text } });
}

function tick(): void {
  vi.advanceTimersByTime(POLL_MS);
}

beforeEach(() => {
  vi.useFakeTimers();
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'serve-transcript-')));
  home = path.join(root, 'home');
  cwd = path.join(root, 'project');
  mkdirSync(home);
  mkdirSync(cwd);
  previousHome = process.env.HOME;
  process.env.HOME = home;
  frames = [];
  follow = new RemoteTranscriptFollow((frame) => { frames.push(frame); });
});

afterEach(() => {
  follow.dispose();
  process.env.HOME = previousHome;
  vi.unstubAllEnvs();
  vi.useRealTimers();
  rmSync(root, { recursive: true, force: true });
});

describe('RemoteTranscriptFollow.follow', () => {
  it('follows nothing when the frame names no directory to read', () => {
    follow.follow('p1', 'claude', undefined);
    tick();
    expect(frames).toEqual([]);
  });

  it('follows nothing for a harness with no transcript source', () => {
    follow.follow('p1', 'not-a-harness', cwd);
    tick();
    expect(frames).toEqual([]);
  });

  it('follows one process once, so following its id again cannot take over', () => {
    writeSession('first.jsonl', [userRecord('from the first harness')]);
    follow.follow('p1', 'claude', cwd);
    tick();
    const afterFirst = frames.length;

    follow.follow('p1', 'claude', path.join(root, 'other-project'));
    tick();

    expect(frames).toHaveLength(afterFirst);
    expect(frames).toEqual([{ type: 'transcript', id: 'p1', blocks: ['user: from the first harness'] }]);
  });

  it('emits a transcript frame carrying the blocks a poll produced', () => {
    writeSession('session.jsonl', [userRecord('first line'), userRecord('second line')]);
    follow.follow('p1', 'claude', cwd);

    tick();
    expect(frames).toEqual([{ type: 'transcript', id: 'p1', blocks: ['user: first line', 'user: second line'] }]);

    // The second poll reads only what arrived since, so nothing is emitted twice.
    tick();
    expect(frames).toHaveLength(1);
  });

  it('emits nothing on a poll with no new blocks, and nothing at all once disposed', () => {
    follow.follow('p1', 'claude', cwd);
    tick();
    expect(frames).toEqual([]);

    writeSession('late.jsonl', [userRecord('written after the first poll')]);
    follow.dispose();
    tick();
    expect(frames).toEqual([]);
  });

  it('emits one terminal OpenCode read error and stops polling', () => {
    const dataHome = path.join(home, '.local', 'share');
    vi.stubEnv('XDG_DATA_HOME', dataHome);
    const directory = path.join(dataHome, 'opencode');
    mkdirSync(directory, { recursive: true });
    using database = new DatabaseSync(path.join(directory, 'opencode.db'));
    database.exec(`
      CREATE TABLE session_v2 (id TEXT PRIMARY KEY, directory TEXT, parent_id TEXT, time_created INTEGER);
      CREATE TABLE session_message (id TEXT PRIMARY KEY, session_id TEXT, type TEXT, time_created INTEGER);
    `);
    database.prepare('INSERT INTO session_v2 VALUES (?, ?, NULL, ?)').run('session', cwd, Date.now());
    follow.follow('p1', 'opencode', cwd);

    tick();
    expect(frames).toEqual([{ type: 'transcript', id: 'p1', blocks: [], error: 'no such column: data' }]);

    database.exec('ALTER TABLE session_message ADD COLUMN data TEXT');
    database.prepare('INSERT INTO session_message VALUES (?, ?, ?, ?, ?)')
      .run('message', 'session', 'user', Date.now(), JSON.stringify({ text: 'later text' }));
    tick();
    expect(frames).toHaveLength(1);
  });

  it('follows two processes at once, each emitting under its own id', () => {
    const other = path.join(root, 'other-project');
    mkdirSync(other);
    writeSession('owner.jsonl', [userRecord('owner line')]);
    writeSessionIn(other, 'child.jsonl', [userRecord('child line')]);
    follow.follow('owner-pid', 'claude', cwd);
    follow.follow('child-pid', 'claude', other);

    tick();

    expect(frames).toEqual([
      { type: 'transcript', id: 'owner-pid', blocks: ['user: owner line'] },
      { type: 'transcript', id: 'child-pid', blocks: ['user: child line'] },
    ]);
  });

  it('forgetting one process stops only its frames', () => {
    const other = path.join(root, 'other-project');
    mkdirSync(other);
    writeSession('owner.jsonl', [userRecord('owner first')]);
    writeSessionIn(other, 'child.jsonl', [userRecord('child first')]);
    follow.follow('owner-pid', 'claude', cwd);
    follow.follow('child-pid', 'claude', other);
    tick();
    frames.length = 0;

    follow.forget('child-pid');
    writeSessionIn(cwd, 'owner.jsonl', [userRecord('owner second')], true);
    writeSessionIn(other, 'child.jsonl', [userRecord('child second')], true);
    tick();

    expect(frames).toEqual([{ type: 'transcript', id: 'owner-pid', blocks: ['user: owner second'] }]);
  });

  it('a terminal error ends only the failing process follow', () => {
    const dataHome = path.join(home, '.local', 'share');
    vi.stubEnv('XDG_DATA_HOME', dataHome);
    const directory = path.join(dataHome, 'opencode');
    mkdirSync(directory, { recursive: true });
    using database = new DatabaseSync(path.join(directory, 'opencode.db'));
    database.exec(`
      CREATE TABLE session_v2 (id TEXT PRIMARY KEY, directory TEXT, parent_id TEXT, time_created INTEGER);
      CREATE TABLE session_message (id TEXT PRIMARY KEY, session_id TEXT, type TEXT, time_created INTEGER);
    `);
    database.prepare('INSERT INTO session_v2 VALUES (?, ?, NULL, ?)').run('session', cwd, Date.now());
    const other = path.join(root, 'other-project');
    mkdirSync(other);
    writeSessionIn(other, 'child.jsonl', [userRecord('child first')]);
    follow.follow('owner-pid', 'opencode', cwd);
    follow.follow('child-pid', 'claude', other);

    tick();
    expect(frames).toEqual([
      { type: 'transcript', id: 'owner-pid', blocks: [], error: 'no such column: data' },
      { type: 'transcript', id: 'child-pid', blocks: ['user: child first'] },
    ]);
    frames.length = 0;

    database.exec('ALTER TABLE session_message ADD COLUMN data TEXT');
    database.prepare('INSERT INTO session_message VALUES (?, ?, ?, ?, ?)')
      .run('message', 'session', 'user', Date.now(), JSON.stringify({ text: 'later text' }));
    writeSessionIn(other, 'child.jsonl', [userRecord('child second')], true);
    tick();

    expect(frames).toEqual([{ type: 'transcript', id: 'child-pid', blocks: ['user: child second'] }]);
  });
});
