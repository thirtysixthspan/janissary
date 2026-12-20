import { describe, it, expect, beforeEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadConfig } from '../config.js';
import { setGitIdentity } from '../git/identity.js';
import { janissaryRoot } from '../janissary-root.js';
import { sandboxSpawn } from './index.js';
import { sandboxAvailable, shouldConfineWorkspace } from './confinement.js';
import { GPU_ACCESS } from './gpu.js';
import { SANDBOX_PROFILE, SANDBOX_PROFILE_OFFLINE, sandboxProfile } from './profile.js';
import { serveWebReads } from './serve-web-reads.js';
import {
  HOME_READ_CARVEINS, HOME_READ_LISTING_DIRS, HOME_WRITE_CARVEOUTS, HOME_WRITE_PREFIX_CARVEOUTS, SECRET_DENY_PATHS,
  LISTING_DIR_PARAMS, READ_CARVEIN_PARAMS, SECRET_DENY_PARAMS, WRITE_CARVEOUT_PARAMS, WRITE_PREFIX_PARAMS,
} from './paths.js';
import { initWorkspaceDir } from '../workspace/index.js';

// A project whose config turns workspace isolation off — the same unconfined path a non-darwin
// remote takes, reachable from any platform the suite runs on.
function configureUnconfined(): void {
  const dir = mkdtempSync(path.join(tmpdir(), 'sandbox-cfg-off-'));
  mkdirSync(path.join(dir, '.janissary'), { recursive: true });
  writeFileSync(path.join(dir, '.janissary', 'config.json'), JSON.stringify({ sandboxWorkspaces: false }));
  loadConfig(dir);
}

// What a pass-through spawn's environment looks like: the caller's own, plus the janissary install
// root, which is added on every path because the task picker inserts the same `$janissary` command
// whether or not the tab it populates is workspaced.
function passedThrough(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const root = process.cwd();
  return {
    ...env, janissary: janissaryRoot(), root, workspace: path.join(root, '.janissary', 'workspace'),
    PATH: `${path.join(janissaryRoot(), 'bin')}:${env.PATH ?? '/usr/bin:/bin'}`,
  };
}

function parenDepth(text: string): number {
  let depth = 0;
  for (const ch of text) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
  }
  return depth;
}

function countOccurrences(text: string, clause: string): number {
  return text.split(clause).length - 1;
}

// The whole parenthesized clause that starts at `start`, through its matching close paren.
function clauseAt(text: string, start: number): string {
  let depth = 0;
  for (let index = start; index < text.length; index++) {
    if (text[index] === '(') depth++;
    else if (text[index] === ')' && --depth === 0) return text.slice(start, index + 1);
  }
  return text.slice(start);
}

function filtersOf(clause: string): string[] {
  return [...clause.matchAll(/\((iokit-[a-z-]+) "([^"]+)"\)/g)].map((match) => `${match[1]} ${match[2]}`);
}

const subpathClause = (param: string): string => `(subpath (param "${param}"))`;
const literalClause = (param: string): string => `(literal (param "${param}"))`;
const prefixClause = (param: string): string => `(prefix (param "${param}"))`;

// `confinedHarnessSpawn` builds the profile with the install's serve-web directory count, which a
// real install never leaves at zero, so the structural checks cover that shape too: at the count
// this checkout yields and at a fixed one, beside the precomputed constants.
const SERVE_WEB_PROFILES = [...new Set([serveWebReads(janissaryRoot()).dirs.length, 3])]
  .flatMap((count) => [false, true].map((offline) => ({ count, profile: sandboxProfile(offline, 0, 0, count) })));
const HARNESS_PROFILES = [SANDBOX_PROFILE, SANDBOX_PROFILE_OFFLINE, ...SERVE_WEB_PROFILES.map(({ profile }) => profile)];
const HOME_READ_DENY = '(deny file-read-data file-read-xattr (subpath (param "HOME")))';
const READ_SECRET_DENY = '(deny file-read-data file-read-xattr\n  (with errno ENOENT)';

describe('sandbox-profile constants', () => {
  it('all harness profiles have balanced parentheses', () => {
    for (const profile of HARNESS_PROFILES) expect(parenDepth(profile)).toBe(0);
  });

  it('the offline variant denies network, the default variant allows it', () => {
    expect(SANDBOX_PROFILE).toContain('(allow network*)');
    expect(SANDBOX_PROFILE).not.toContain('(deny network*)');
    expect(SANDBOX_PROFILE_OFFLINE).toContain('(deny network*)');
  });

  it('allows only UUID-shaped temporary siblings for atomic Claude configuration writes', () => {
    expect(SANDBOX_PROFILE).toContain(String.raw`(regex #"/\.claude\.json\.[0-9a-f-]+\.tmp$")`);
    expect(SANDBOX_PROFILE).not.toContain('(prefix (param "W');
  });

  it('pairs every path table entry with exactly one literal and one real param', () => {
    const tables: { paths: readonly string[]; params: { literal: string[]; real: string[] } }[] = [
      { paths: HOME_WRITE_CARVEOUTS, params: WRITE_CARVEOUT_PARAMS },
      { paths: HOME_READ_CARVEINS, params: READ_CARVEIN_PARAMS },
      { paths: SECRET_DENY_PATHS, params: SECRET_DENY_PARAMS },
      { paths: HOME_READ_LISTING_DIRS, params: LISTING_DIR_PARAMS },
      { paths: HOME_WRITE_PREFIX_CARVEOUTS, params: WRITE_PREFIX_PARAMS },
    ];
    for (const { paths, params } of tables) {
      expect(params.literal).toHaveLength(paths.length);
      expect(params.real).toHaveLength(paths.length);
      expect(new Set([...params.literal, ...params.real]).size).toBe(2 * paths.length);
    }
  });

  it('emits each table param with its clause shape over every harness profile', () => {
    const shapes: { params: { literal: string[]; real: string[] }; clause: (param: string) => string; times: number }[] = [
      { params: WRITE_CARVEOUT_PARAMS, clause: subpathClause, times: 1 },
      { params: READ_CARVEIN_PARAMS, clause: subpathClause, times: 1 },
      { params: SECRET_DENY_PARAMS, clause: subpathClause, times: 2 },
      { params: LISTING_DIR_PARAMS, clause: literalClause, times: 1 },
      { params: WRITE_PREFIX_PARAMS, clause: prefixClause, times: 1 },
    ];
    for (const profile of HARNESS_PROFILES) {
      for (const { params, clause, times } of shapes) {
        for (const param of [...params.literal, ...params.real]) {
          expect(countOccurrences(profile, clause(param))).toBe(times);
        }
      }
      for (const param of [...WRITE_PREFIX_PARAMS.literal, ...WRITE_PREFIX_PARAMS.real]) {
        expect(profile).not.toContain(subpathClause(param));
      }
    }
  });

  it('uses literal, never subpath, clauses for listing directories', () => {
    for (const profile of HARNESS_PROFILES) {
      for (const param of [...LISTING_DIR_PARAMS.literal, ...LISTING_DIR_PARAMS.real]) {
        expect(profile).toContain(literalClause(param));
        expect(profile).not.toContain(subpathClause(param));
      }
    }
  });

  // The secret clause text appears in both the write deny and the read deny, so ordering is pinned
  // per family: the write deny after the write carve-outs, the read deny after the read carve-ins.
  it('keeps secret denies after their carve-ins and the $HOME deny before the read carve-ins', () => {
    const lastIndexOfAny = (profile: string, clause: (param: string) => string, params: { literal: string[]; real: string[] }): number =>
      Math.max(...[...params.literal, ...params.real].map((param) => profile.lastIndexOf(clause(param))));

    for (const profile of HARNESS_PROFILES) {
      const writeSecretDeny = profile.indexOf('(deny file-write*');
      const readSecretDeny = profile.indexOf(READ_SECRET_DENY);
      const homeReadDeny = profile.indexOf(HOME_READ_DENY);
      const broadReadAllow = profile.indexOf('(allow file-read*)');
      const lastWriteCarve = lastIndexOfAny(profile, subpathClause, WRITE_CARVEOUT_PARAMS);
      const lastWritePrefix = lastIndexOfAny(profile, prefixClause, WRITE_PREFIX_PARAMS);
      const lastReadCarve = lastIndexOfAny(profile, subpathClause, READ_CARVEIN_PARAMS);
      const lastListing = lastIndexOfAny(profile, literalClause, LISTING_DIR_PARAMS);
      const firstReadCarve = Math.min(...READ_CARVEIN_PARAMS.literal.map((param) => profile.indexOf(subpathClause(param))));

      for (const index of [writeSecretDeny, readSecretDeny, homeReadDeny, broadReadAllow]) {
        expect(index).toBeGreaterThanOrEqual(0);
      }
      expect(writeSecretDeny).toBeGreaterThan(lastWriteCarve);
      expect(writeSecretDeny).toBeGreaterThan(lastWritePrefix);
      expect(readSecretDeny).toBeGreaterThan(lastReadCarve);
      expect(readSecretDeny).toBeGreaterThan(lastListing);
      expect(homeReadDeny).toBeGreaterThan(broadReadAllow);
      expect(readSecretDeny).toBeGreaterThan(homeReadDeny);
      expect(homeReadDeny).toBeLessThan(firstReadCarve);

      for (const param of [...SECRET_DENY_PARAMS.literal, ...SECRET_DENY_PARAMS.real]) {
        const clause = subpathClause(param);
        const first = profile.indexOf(clause);
        const last = profile.lastIndexOf(clause);
        expect(first).toBeGreaterThanOrEqual(0);
        expect(first).toBeGreaterThan(lastWriteCarve);
        expect(first).toBeGreaterThan(lastWritePrefix);
        expect(last).toBeGreaterThan(lastReadCarve);
        expect(last).toBeGreaterThan(lastWriteCarve);
      }
    }
  });

  it('places each serve-web read once, after the $HOME deny and before the read secret deny', () => {
    const profiles = [{ count: 0, profile: SANDBOX_PROFILE }, { count: 0, profile: SANDBOX_PROFILE_OFFLINE }, ...SERVE_WEB_PROFILES];
    for (const { count, profile } of profiles) {
      const dirParams = Array.from({ length: count }, (_, index) => [`SERVE_WEB_READ_${index}_L`, `SERVE_WEB_READ_${index}_R`]).flat();
      const clauses = [
        literalClause('SERVE_WEB_PACKAGE_JSON_L'), literalClause('SERVE_WEB_PACKAGE_JSON_R'), ...dirParams.map((param) => subpathClause(param)),
      ];
      for (const clause of clauses) {
        expect(countOccurrences(profile, clause)).toBe(1);
        expect(profile.indexOf(clause)).toBeGreaterThan(profile.indexOf(HOME_READ_DENY));
        expect(profile.indexOf(clause)).toBeLessThan(profile.indexOf(READ_SECRET_DENY));
      }
      expect(profile).not.toContain(subpathClause(`SERVE_WEB_READ_${count}_L`));
    }
  });
});

describe('sandbox-profile GPU access', () => {
  const profiles = HARNESS_PROFILES;

  it('includes the GPU rules exactly once in every harness profile', () => {
    for (const profile of profiles) expect(countOccurrences(profile, GPU_ACCESS)).toBe(1);
  });

  it('opens only GPU and IOSurface user clients, never IOKit as a whole', () => {
    for (const profile of profiles) {
      expect(profile).not.toContain('(allow iokit-open)');
      expect(countOccurrences(profile, '(allow iokit-open')).toBe(1);
      expect(filtersOf(clauseAt(profile, profile.indexOf('(allow iokit-open')))).toEqual([
        'iokit-user-client-class AGXDeviceUserClient',
        'iokit-connection IOAccelerator',
        'iokit-user-client-class IOAccelerationUserClient',
        'iokit-user-client-class IOSurfaceRootUserClient',
        'iokit-user-client-class IOSurfaceSendRight',
      ]);
    }
  });

  it('lets Metal hand its compiler service only the shader cache folders', () => {
    for (const profile of profiles) {
      expect(countOccurrences(profile, 'file-issue-extension')).toBe(1);
      const clause = clauseAt(profile, profile.indexOf('(allow file-issue-extension'));
      expect(clause).toContain('(extension-class "com.apple.app-sandbox.read-write")');
      expect(clause).toContain('(require-not (vnode-type SYMLINK))');
      expect(clause).toContain('(subpath (param "DARWIN_USER_CACHE_DIR"))');
      expect(clause).toContain(String.raw`(regex #"/com\.apple\.(metalfe|gpuarchiver)(/|$)")`);
    }
  });

  it('denies the hardware identifiers after allowing registry reads', () => {
    for (const profile of profiles) {
      const allow = profile.indexOf('(allow iokit-get-properties)');
      const deny = profile.indexOf('(deny iokit-get-properties');
      expect(allow).toBeGreaterThanOrEqual(0);
      expect(deny).toBeGreaterThan(allow);
      expect(countOccurrences(profile, '(allow iokit-get-properties')).toBe(1);
      expect(filtersOf(clauseAt(profile, deny))).toEqual([
        'iokit-property IOPlatformSerialNumber',
        'iokit-property IOPlatformUUID',
        'iokit-property serial-number',
      ]);
    }
  });
});

describe('sandboxSpawn', () => {
  beforeEach(() => {
    loadConfig(mkdtempSync(path.join(tmpdir(), 'sandbox-cfg-')));
  });

  it('passes the command and args through unchanged when workspaceDir is undefined', () => {
    const env = { PATH: '/usr/bin' };
    const result = sandboxSpawn({}, 'bash', ['-lc', 'echo hi'], env);
    expect(result).toEqual({ command: 'bash', args: ['-lc', 'echo hi'], env: passedThrough(env) });
  });

  it('passes the command and args through unchanged when sandboxWorkspaces is configured off', () => {
    configureUnconfined();
    const env = { PATH: '/usr/bin' };
    const result = sandboxSpawn({ workspaceDir: '/tmp/whatever' }, 'bash', ['-lc', 'echo hi'], env);
    expect(result).toEqual({ command: 'bash', args: ['-lc', 'echo hi'], env: passedThrough(env) });
  });

  // A non-darwin remote and a host with the toggle off take the same unconfined path, and a
  // workspaced tab on either still pushes over HTTPS with `gh auth git-credential` — so the
  // credential has to arrive there too, even though nothing is being sandboxed.
  it('still injects the GitHub credential for a workspaced spawn when nothing is confined', () => {
    configureUnconfined();
    const workspaceDir = mkdtempSync(path.join(tmpdir(), 'sandbox-ws-'));
    mkdirSync(`${workspaceDir}.tmp`, { recursive: true });
    const result = sandboxSpawn({ workspaceDir, tokens: { github: 'scoped-token' } }, 'bash', [], { PATH: '/usr/bin' });
    expect(result.command).toBe('bash');
    expect(result.env.GH_TOKEN).toBe('scoped-token');
    expect(result.env.GH_CONFIG_DIR).toBe(path.join(realpathSync(`${workspaceDir}.tmp`), 'gh-config'));
    rmSync(`${workspaceDir}.tmp`, { recursive: true, force: true });
    rmSync(workspaceDir, { recursive: true, force: true });
  });

  // The pass-through path scrubs nothing else, which is deliberate, but a credential only the
  // janissary process reads does not belong in a spawn even as an ambient copy.
  it('drops an ambient search key from an unconfined workspace spawn and scrubs nothing else', () => {
    configureUnconfined();
    const workspaceDir = mkdtempSync(path.join(tmpdir(), 'sandbox-ws-'));
    const env = {
      PATH: '/usr/bin', SSH_AUTH_SOCK: '/tmp/agent.sock', NPM_TOKEN: 'ambient',
      TAVILY_API_KEY: 'ambient', TINYFISH_API_KEY: 'ambient',
    };
    const result = sandboxSpawn({ workspaceDir, tokens: { github: 'scoped-token' } }, 'bash', [], env);
    expect(result.env.SSH_AUTH_SOCK).toBe('/tmp/agent.sock');
    expect(result.env.NPM_TOKEN).toBe('ambient');
    expect(result.env.PATH).toBe(`${path.join(janissaryRoot(), 'bin')}:/usr/bin`);
    expect(result.env.TAVILY_API_KEY).toBeUndefined();
    expect(result.env.TINYFISH_API_KEY).toBeUndefined();
    rmSync(workspaceDir, { recursive: true, force: true });
  });

  it('sets no GitHub credential on an unconfined spawn that has no workspaceDir', () => {
    configureUnconfined();
    const env = { PATH: '/usr/bin' };
    const result = sandboxSpawn({ tokens: { github: 'scoped-token' } }, 'bash', [], env);
    expect(result).toEqual({ command: 'bash', args: [], env: passedThrough(env) });
  });

  // A workspaced claude harness on a host that cannot confine anything — a Linux remote, most
  // commonly — is exactly the case the token file exists for: no Keychain, and its own credentials
  // file denied. The credential has to reach it there too.
  it('still injects the Claude credential for a workspaced spawn when nothing is confined', () => {
    configureUnconfined();
    const workspaceDir = mkdtempSync(path.join(tmpdir(), 'sandbox-ws-'));
    const result = sandboxSpawn({ workspaceDir, tokens: { claude: 'subscription-token' } }, 'bash', [], { PATH: '/usr/bin' });
    expect(result.command).toBe('bash');
    expect(result.env.CLAUDE_CODE_OAUTH_TOKEN).toBe('subscription-token');
    rmSync(workspaceDir, { recursive: true, force: true });
  });

  it('sets no Claude credential on an unconfined spawn that has no workspaceDir', () => {
    configureUnconfined();
    const env = { PATH: '/usr/bin' };
    const result = sandboxSpawn({ tokens: { claude: 'subscription-token' } }, 'bash', [], env);
    expect(result).toEqual({ command: 'bash', args: [], env: passedThrough(env) });
  });

  it.skipIf(!sandboxAvailable())('wraps the command in sandbox-exec when a workspaceDir is given and sandboxing is available', () => {
    const workspaceDir = mkdtempSync(path.join(tmpdir(), 'sandbox-ws-'));
    const result = sandboxSpawn({ workspaceDir }, 'bash', ['-lc', 'echo hi']);
    expect(result.command).toBe('sandbox-exec');
    expect(result.args[0]).toBe('-p');
    expect(result.args).toContain('--');
    const tail = result.args.slice(result.args.indexOf('--') + 1);
    expect(tail).toEqual(['bash', '-lc', 'echo hi']);
    rmSync(workspaceDir, { recursive: true, force: true });
  });

  it('sets the janissary install root on an unconfined workspaced spawn too', () => {
    configureUnconfined();
    const workspaceDir = mkdtempSync(path.join(tmpdir(), 'sandbox-ws-'));
    const result = sandboxSpawn({ workspaceDir }, 'bash', [], { PATH: '/usr/bin' });
    expect(result.env.janissary).toBe(janissaryRoot());
    rmSync(workspaceDir, { recursive: true, force: true });
  });

  // The picker inserts the same command on any tab and cannot know which are workspaced, so a plain
  // tab needs the variable as much as a confined one does.
  it('sets the janissary install root on a spawn with no workspaceDir at all', () => {
    const result = sandboxSpawn({}, 'bash', [], { PATH: '/usr/bin' });
    expect(result.env.janissary).toBe(janissaryRoot());
  });

  it('still injects the OpenCode credential for a workspaced spawn when nothing is confined', () => {
    configureUnconfined();
    const workspaceDir = mkdtempSync(path.join(tmpdir(), 'sandbox-ws-'));
    const result = sandboxSpawn({ workspaceDir, tokens: { opencode: 'oc_live_key' } }, 'bash', [], { PATH: '/usr/bin' });
    expect(result.command).toBe('bash');
    expect(result.env.OPENCODE_API_KEY).toBe('oc_live_key');
    rmSync(workspaceDir, { recursive: true, force: true });
  });

  it('still injects the Kilo credential for a workspaced spawn when nothing is confined', () => {
    configureUnconfined();
    const workspaceDir = mkdtempSync(path.join(tmpdir(), 'sandbox-ws-'));
    const result = sandboxSpawn({ workspaceDir, tokens: { kilo: 'kilo_live_key' } }, 'bash', [], { PATH: '/usr/bin' });
    expect(result.command).toBe('bash');
    expect(result.env.KILO_API_KEY).toBe('kilo_live_key');
    rmSync(workspaceDir, { recursive: true, force: true });
  });

  // The search runs in the janissary process, so the unconfined path injects neither search key
  // even when both token files are configured, just as the confined path does.
  it('injects neither web search credential for a workspaced spawn when nothing is confined', () => {
    configureUnconfined();
    const workspaceDir = mkdtempSync(path.join(tmpdir(), 'sandbox-ws-'));
    const tokens = { tavily: 'tvly_live_key', tinyfish: 'tinyfish_live_key' };
    const result = sandboxSpawn({ workspaceDir, tokens }, 'bash', [], { PATH: '/usr/bin' });
    expect(result.command).toBe('bash');
    expect(result.env.TAVILY_API_KEY).toBeUndefined();
    expect(result.env.TINYFISH_API_KEY).toBeUndefined();
    rmSync(workspaceDir, { recursive: true, force: true });
  });

  it('still injects both Gemini variables for a workspaced spawn when nothing is confined', () => {
    configureUnconfined();
    const workspaceDir = mkdtempSync(path.join(tmpdir(), 'sandbox-ws-'));
    const result = sandboxSpawn({ workspaceDir, tokens: { gemini: 'AIzaSyExample' } }, 'bash', [], { PATH: '/usr/bin' });
    expect(result.command).toBe('bash');
    expect(result.env.GEMINI_API_KEY).toBe('AIzaSyExample');
    expect(result.env.GOOGLE_GENERATIVE_AI_API_KEY).toBe('AIzaSyExample');
    rmSync(workspaceDir, { recursive: true, force: true });
  });

});

describe('sandboxSpawn project paths', () => {
  const project = path.join(process.cwd(), 'temp', 'project with spaces');
  const workspace = path.join(project, '.janissary', 'workspace');

  beforeEach(() => {
    configureUnconfined();
    initWorkspaceDir(project);
    return () => { initWorkspaceDir(process.cwd()); };
  });

  it('supplies all three path variables to an unconfined workspace process', () => {
    const result = sandboxSpawn({ workspaceDir: path.join(workspace, 'helper') }, 'sh', [], { root: '/old/root' });

    expect(result.command).toBe('sh');
    expect(result.env).toMatchObject({ janissary: janissaryRoot(), root: project, workspace });
  });

  it('supplies project paths to a process without a workspace too', () => {
    const result = sandboxSpawn({}, 'sh', [], {});

    expect(result.env).toEqual({
      janissary: janissaryRoot(), root: project, workspace, PATH: `${path.join(janissaryRoot(), 'bin')}:/usr/bin:/bin`,
    });
  });

  it('lets shell commands expand paths containing spaces and address a named clone', () => {
    const result = sandboxSpawn({}, 'sh', ['-c', String.raw`printf '%s\n' "$janissary" "$root" "$workspace/helper"`], {});
    const output = execFileSync(result.command, result.args, { env: result.env, encoding: 'utf8' });

    expect(output.split('\n')).toEqual([janissaryRoot(), project, path.join(workspace, 'helper'), '']);
  });
});

describe('workspace confinement decision', () => {
  it.each([
    { state: 'enabled and available', workspace: true, enabled: true, available: true, expected: true },
    { state: 'disabled by config', workspace: true, enabled: false, available: true, expected: false },
    { state: 'unavailable on host', workspace: true, enabled: true, available: false, expected: false },
    { state: 'missing workspace', workspace: false, enabled: true, available: true, expected: false },
  ])('reports confinement when $state', ({ workspace, enabled, available, expected }) => {
    expect(shouldConfineWorkspace(workspace, enabled, available)).toBe(expected);
  });

  it('reports the same decision sandboxSpawn uses for a local workspace', () => {
    loadConfig(mkdtempSync(path.join(tmpdir(), 'sandbox-cfg-')));
    expect(shouldConfineWorkspace(true, true, sandboxAvailable())).toBe(sandboxAvailable());
  });
});

// The identity is read from the module cache rather than from `SandboxOptions`, so these set it
// directly and clear it afterwards — an identity left behind would change every other spawn in the
// suite, which is the same reason the injection is gated on `workspaceDir`.
describe('sandboxSpawn git identity', () => {
  beforeEach(() => {
    loadConfig(mkdtempSync(path.join(tmpdir(), 'sandbox-cfg-')));
    setGitIdentity({ name: 'Ada Lovelace', email: 'ada@example.com' });
    return () => { setGitIdentity({}); };
  });

  // A remote workspace on a Linux host takes the unconfined path, and that is precisely where the
  // machine's own git config is the wrong user's — so the identity has to arrive there too.
  it('injects it for a workspaced spawn when nothing is confined', () => {
    configureUnconfined();
    setGitIdentity({ name: 'Ada Lovelace', email: 'ada@example.com' });
    const workspaceDir = mkdtempSync(path.join(tmpdir(), 'sandbox-ws-'));
    const result = sandboxSpawn({ workspaceDir }, 'bash', [], { PATH: '/usr/bin' });
    expect(result.command).toBe('bash');
    expect(result.env.GIT_AUTHOR_NAME).toBe('Ada Lovelace');
    expect(result.env.GIT_COMMITTER_EMAIL).toBe('ada@example.com');
    rmSync(workspaceDir, { recursive: true, force: true });
  });

  it('injects nothing on a spawn that has no workspaceDir', () => {
    configureUnconfined();
    setGitIdentity({ name: 'Ada Lovelace', email: 'ada@example.com' });
    const env = { PATH: '/usr/bin' };
    expect(sandboxSpawn({}, 'bash', [], env)).toEqual({ command: 'bash', args: [], env: passedThrough(env) });
  });

  // The user who opened janissary is the author, not whoever the spawning environment names.
  it('overrides an ambient author already in the environment', () => {
    configureUnconfined();
    setGitIdentity({ name: 'Ada Lovelace', email: 'ada@example.com' });
    const workspaceDir = mkdtempSync(path.join(tmpdir(), 'sandbox-ws-'));
    const result = sandboxSpawn({ workspaceDir }, 'bash', [], { GIT_AUTHOR_NAME: 'build-bot' });
    expect(result.env.GIT_AUTHOR_NAME).toBe('Ada Lovelace');
    rmSync(workspaceDir, { recursive: true, force: true });
  });

  it('injects nothing for a workspaced spawn when no identity has been loaded', () => {
    configureUnconfined();
    setGitIdentity({});
    const workspaceDir = mkdtempSync(path.join(tmpdir(), 'sandbox-ws-'));
    const env = { PATH: '/usr/bin' };
    expect(sandboxSpawn({ workspaceDir }, 'bash', [], env)).toEqual({ command: 'bash', args: [], env: passedThrough(env) });
    rmSync(workspaceDir, { recursive: true, force: true });
  });
});
