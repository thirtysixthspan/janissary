import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { runOpenCodeApi } from './opencode-api.js';

const DECOY_DATA_HOME = '/ambient/opencode-data';

let root: string;
let workspaceDir: string;
let dataHome: string;

function envReport(value: unknown): Readonly<{ xdg?: string; pwd?: string }> {
  if (typeof value !== 'object' || value === null) return {};
  const record = value as Record<string, unknown>;
  return {
    ...(typeof record.xdg === 'string' && { xdg: record.xdg }),
    ...(typeof record.pwd === 'string' && { pwd: record.pwd }),
  };
}

beforeEach(() => {
  mkdirSync('temp', { recursive: true });
  root = realpathSync(mkdtempSync(path.join(process.cwd(), 'temp', 'opencode-api-')));
  workspaceDir = path.join(root, 'workspace');
  dataHome = path.join(`${workspaceDir}.tmp`, 'opencode-data');
  mkdirSync(workspaceDir);
  const binDir = path.join(root, 'bin');
  mkdirSync(binDir);
  const fake = path.join(binDir, 'opencode');
  writeFileSync(fake, "#!/usr/bin/env node\nprocess.stdout.write(JSON.stringify({ xdg: process.env.XDG_DATA_HOME ?? '', pwd: process.env.PWD ?? '' }) + '\\n');\n");
  chmodSync(fake, 0o755);
  vi.stubEnv('PATH', `${binDir}:${process.env.PATH ?? ''}`);
  vi.stubEnv('XDG_DATA_HOME', DECOY_DATA_HOME);
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

describe('runOpenCodeApi environment', () => {
  it('enters the workspace-private OpenCode data home prepared for the child', async () => {
    mkdirSync(path.join(dataHome, 'opencode'), { recursive: true });
    writeFileSync(path.join(dataHome, 'opencode', 'auth.json'), '{}');

    const result = await runOpenCodeApi(['session.list'], workspaceDir);

    expect(result.ok).toBe(true);
    expect(envReport(result.data)).toEqual({ xdg: realpathSync(dataHome), pwd: workspaceDir });
  });

  it('inherits the ambient data home when no private home was prepared for the child', async () => {
    const result = await runOpenCodeApi(['session.list'], workspaceDir);

    expect(result.ok).toBe(true);
    expect(envReport(result.data)).toEqual({ xdg: DECOY_DATA_HOME, pwd: workspaceDir });
  });
});
