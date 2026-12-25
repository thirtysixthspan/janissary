import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { getConfig, loadConfig } from '../../config.js';
import { setGitIdentity } from '../../git/identity.js';
import { BROWSER_SANDBOX_PROFILE } from './profile.js';
import {
  BROWSER_PORT_BAND_COUNT, BROWSER_PORT_BAND_FIRST, BROWSER_PORT_BAND_LAST,
} from './ports.js';
import { sandboxAvailable, sandboxSpawn } from '../index.js';
import { SANDBOX_PROFILE, SANDBOX_PROFILE_OFFLINE, sandboxProfile } from '../profile.js';
import { serveWebReads } from '../serve-web-reads.js';
import { janissaryRoot } from '../../janissary-root.js';

const AMBIENT_SECRETS = {
  PATH: '/usr/bin',
  HOME: '/home/ada',
  NPM_TOKEN: 'sentinel-npm',
  AWS_SECRET_ACCESS_KEY: 'sentinel-aws',
  SSH_AUTH_SOCK: 'sentinel-ssh-agent',
  ANTHROPIC_API_KEY: 'sentinel-anthropic',
  OPENAI_API_KEY: 'sentinel-openai',
  GEMINI_API_KEY: 'sentinel-gemini',
};

const PROJECT_CREDENTIALS = {
  github: 'scoped-github', claude: 'scoped-claude', opencode: 'scoped-opencode', gemini: 'scoped-gemini',
};

const BROWSER_PATHS = {
  chromiumDir: '/pw/Chrome.app',
  appDir: '/app',
  appEntryDir: '/app/src',
  playwrightDirs: ['/app/node_modules/playwright', '/app/node_modules/playwright-core'],
};

let temporaryRoots: string[];

function temporaryRoot(prefix: string): string {
  const root = mkdtempSync(path.join(tmpdir(), prefix));
  temporaryRoots.push(root);
  return root;
}

function configureUnconfined(): void {
  const dir = temporaryRoot('sandbox-cfg-off-');
  mkdirSync(path.join(dir, '.janissary'), { recursive: true });
  writeFileSync(path.join(dir, '.janissary', 'config.json'), JSON.stringify({ sandboxWorkspaces: false }));
  loadConfig(dir);
}

function secretsIn(env: NodeJS.ProcessEnv): string[] {
  const forbidden = [
    ...Object.values(AMBIENT_SECRETS).filter((value) => value.startsWith('sentinel-')),
    ...Object.values(PROJECT_CREDENTIALS),
    'ada@example.com',
  ];
  const present = new Set(Object.values(env));
  return forbidden.filter((value) => present.has(value));
}

describe('sandbox browser spawning', () => {
  beforeEach(() => {
    temporaryRoots = [];
    loadConfig(temporaryRoot('sandbox-cfg-'));
    setGitIdentity({});
  });

  afterEach(() => {
    for (const root of temporaryRoots) rmSync(root, { recursive: true, force: true });
  });

  it('denies the whole browser port band after the general network rule', () => {
    for (const port of [BROWSER_PORT_BAND_FIRST, BROWSER_PORT_BAND_LAST]) {
      expect(SANDBOX_PROFILE).toContain(`(remote ip "localhost:${port}")`);
      expect(SANDBOX_PROFILE_OFFLINE).toContain(`(remote ip "localhost:${port}")`);
    }
    expect(SANDBOX_PROFILE).not.toContain(`(remote ip "localhost:${BROWSER_PORT_BAND_FIRST - 1}")`);
    expect(SANDBOX_PROFILE.match(/\(remote ip "localhost:\d+"\)/g)).toHaveLength(BROWSER_PORT_BAND_COUNT);
    expect(SANDBOX_PROFILE.indexOf('(deny network-outbound'))
      .toBeGreaterThan(SANDBOX_PROFILE.indexOf('(allow network*)'));
    expect(SANDBOX_PROFILE_OFFLINE.indexOf('(deny network-outbound'))
      .toBeGreaterThan(SANDBOX_PROFILE_OFFLINE.indexOf('(deny network*)'));
  });

  it.skipIf(!sandboxAvailable())('gives a spawn with no browser the same band-denying profile as any other', () => {
    const workspaceDir = temporaryRoot('sandbox-ws-');
    const plain = sandboxSpawn({ workspaceDir }, 'bash', []);
    const offline = sandboxSpawn({ workspaceDir, offline: true }, 'bash', []);
    const serveWebDirs = serveWebReads(janissaryRoot()).dirs.length;
    expect(plain.args[1]).toBe(serveWebDirs === 0 ? SANDBOX_PROFILE : sandboxProfile(false, 0, 0, serveWebDirs));
    expect(offline.args[1]).toBe(serveWebDirs === 0 ? SANDBOX_PROFILE_OFFLINE : sandboxProfile(true, 0, 0, serveWebDirs));
    for (const result of [plain, offline]) {
      expect(result.args[1]).toContain(`(remote ip "localhost:${BROWSER_PORT_BAND_FIRST}")`);
      expect(result.args.filter((_, index) => result.args[index - 1] === '-D').map((value) => value.split('=', 1)[0]))
        .not.toContain('BROWSER_ENDPOINT');
    }
  });

  it.skipIf(!sandboxAvailable())('binds the Playwright params to real directories for every sandboxed spawn', () => {
    const workspaceDir = temporaryRoot('sandbox-ws-');
    const result = sandboxSpawn({ workspaceDir }, 'bash', []);
    const dValues = new Map(result.args
      .filter((_, index) => result.args[index - 1] === '-D')
      .map((value) => [value.slice(0, value.indexOf('=')), value.slice(value.indexOf('=') + 1)]));
    for (const param of ['PLAYWRIGHT_DIR', 'PLAYWRIGHT_CORE_DIR']) {
      const value = dValues.get(param);
      expect(value).toBeTruthy();
      expect(existsSync(value ?? '')).toBe(true);
    }
    expect(dValues.get('PLAYWRIGHT_DIR')).not.toBe(dValues.get('PLAYWRIGHT_CORE_DIR'));
    expect(SANDBOX_PROFILE).toContain('(subpath (param "PLAYWRIGHT_DIR"))');
    expect(SANDBOX_PROFILE).toContain('(subpath (param "PLAYWRIGHT_CORE_DIR"))');
  });

  it.skipIf(!sandboxAvailable())('selects the browser profile and its own short param list', () => {
    const workspaceDir = temporaryRoot('sandbox-ws-');
    const result = sandboxSpawn({ workspaceDir, browser: BROWSER_PATHS }, 'node', ['main.js']);
    expect(result.args[0]).toBe('-p');
    expect(result.args[1]).toBe(BROWSER_SANDBOX_PROFILE);
    expect(result.args[1]).not.toBe(SANDBOX_PROFILE);
    const dNames = result.args.filter((_, index) => result.args[index - 1] === '-D')
      .map((value) => value.split('=', 1)[0]);
    expect(dNames).not.toContain('GIT_OBJECTS');
    expect(dNames).not.toContain('SELF_DIR_L');
    expect(dNames).not.toContain('PLAYWRIGHT_DIR');
  });

  it.skipIf(!sandboxAvailable())('wraps a browser spawn when no harness workspace is in play', () => {
    const scratchDir = temporaryRoot('sandbox-browser-scratch-');
    const result = sandboxSpawn({ workspaceDir: scratchDir, browser: BROWSER_PATHS }, 'node', ['main.js']);
    expect(result.command).toBe('sandbox-exec');
    expect(result.args[1]).toBe(BROWSER_SANDBOX_PROFILE);
  });

  it.skipIf(!sandboxAvailable())('injects no credentials into a browser spawn', () => {
    const workspaceDir = temporaryRoot('sandbox-ws-');
    const result = sandboxSpawn(
      { workspaceDir, browser: BROWSER_PATHS, tokens: { github: 'scoped-token' } },
      'node', ['main.js'], { PATH: '/usr/bin', NPM_TOKEN: 'ambient' },
    );
    expect(result.env.GH_TOKEN).toBeUndefined();
    expect(result.env.NPM_TOKEN).toBeUndefined();
    expect(result.env.TMPDIR).toBeTruthy();
  });

  it('hands a browser no credentials when the host cannot confine it', () => {
    configureUnconfined();
    const workspaceDir = temporaryRoot('sandbox-ws-');
    setGitIdentity({ name: 'Ada', email: 'ada@example.com' });
    const result = sandboxSpawn(
      { workspaceDir, browser: BROWSER_PATHS, tokens: PROJECT_CREDENTIALS },
      'node', ['main.js'], AMBIENT_SECRETS,
    );
    expect(secretsIn(result.env)).toEqual([]);
  });

  it('gives a browser no JANISSARY_DEMOS_REPOSITORY when the host cannot confine it, even with a valid setting and an ambient value', () => {
    configureUnconfined();
    const savedDemos = getConfig().demos;
    getConfig().demos = { repository: 'owner/name' };
    try {
      const workspaceDir = temporaryRoot('sandbox-ws-');
      const result = sandboxSpawn(
        { workspaceDir, browser: BROWSER_PATHS },
        'node', ['main.js'],
        { ...AMBIENT_SECRETS, JANISSARY_DEMOS_REPOSITORY: 'ambient/demo' },
      );
      expect(result.env).not.toHaveProperty('JANISSARY_DEMOS_REPOSITORY');
    } finally {
      if (savedDemos === undefined) delete getConfig().demos;
      else getConfig().demos = savedDemos;
    }
  });

  it.skipIf(!sandboxAvailable())('gives a confined browser no JANISSARY_DEMOS_REPOSITORY even with a valid setting and an ambient value', () => {
    const savedDemos = getConfig().demos;
    getConfig().demos = { repository: 'owner/name' };
    try {
      const workspaceDir = temporaryRoot('sandbox-ws-');
      const result = sandboxSpawn(
        { workspaceDir, browser: BROWSER_PATHS },
        'node', ['main.js'],
        { ...AMBIENT_SECRETS, JANISSARY_DEMOS_REPOSITORY: 'ambient/demo' },
      );
      expect(result.command).toBe('sandbox-exec');
      expect(result.env).not.toHaveProperty('JANISSARY_DEMOS_REPOSITORY');
    } finally {
      if (savedDemos === undefined) delete getConfig().demos;
      else getConfig().demos = savedDemos;
    }
  });

  it('gives an unconfined harness its credentials instead', () => {
    configureUnconfined();
    const workspaceDir = temporaryRoot('sandbox-ws-');
    const result = sandboxSpawn(
      { workspaceDir, tokens: PROJECT_CREDENTIALS }, 'bash', ['-lc', 'git push'], AMBIENT_SECRETS,
    );
    expect(result.env.GH_TOKEN).toBe('scoped-github');
  });

  it('keeps a browser usable while unconfined and returns its command unwrapped', () => {
    configureUnconfined();
    const workspaceDir = temporaryRoot('sandbox-ws-');
    const result = sandboxSpawn(
      { workspaceDir, browser: BROWSER_PATHS }, 'node', ['main.js'],
      { ...AMBIENT_SECRETS, PLAYWRIGHT_BROWSERS_PATH: '/custom/browsers', NODE_OPTIONS: '--require=/tmp/evil.js' },
    );
    expect(result.command).toBe('node');
    expect(result.args).toEqual(['main.js']);
    expect(result.env.PATH).toBe('/usr/bin');
    expect(result.env.HOME).toBe('/home/ada');
    expect(result.env.TMPDIR).toBeTruthy();
    expect(result.env.PLAYWRIGHT_BROWSERS_PATH).toBe('/custom/browsers');
    expect(result.env.NODE_OPTIONS).toBeUndefined();
  });

  it.skipIf(!sandboxAvailable())('hands a confined browser no provider keys either', () => {
    const workspaceDir = temporaryRoot('sandbox-ws-');
    setGitIdentity({ name: 'Ada', email: 'ada@example.com' });
    const result = sandboxSpawn(
      { workspaceDir, browser: BROWSER_PATHS, tokens: PROJECT_CREDENTIALS },
      'node', ['main.js'], AMBIENT_SECRETS,
    );
    expect(secretsIn(result.env)).toEqual([]);
    expect(result.env.TMPDIR).toBeTruthy();
  });
});
