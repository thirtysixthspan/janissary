import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { agentCredentialEnv, withJanissaryHome, withWorkspaceCredentials, workspaceEnv } from './environment.js';
import { confinedHarnessSpawn } from './harness-spawn.js';
import { sandboxSpawn } from './index.js';
import { janissaryRoot } from '../janissary-root.js';
import { initWorkspaceDir } from '../workspace/index.js';
import { workspaceDirectories } from '../workspace/directories.js';
import { getConfig } from '../config.js';

describe('agentCredentialEnv', () => {
  it('maps every harness token a spawned process reads to each variable its row names', () => {
    expect(agentCredentialEnv({
      claude: 'c', opencode: 'o', kilo: 'k', gemini: 'g',
    })).toEqual({
      CLAUDE_CODE_OAUTH_TOKEN: 'c',
      OPENCODE_API_KEY: 'o',
      KILO_API_KEY: 'k',
      GEMINI_API_KEY: 'g',
      GOOGLE_GENERATIVE_AI_API_KEY: 'g',
    });
  });

  // The search and the synthesis run in the janissary process, so an agent outside a workspace has
  // no use for any of these keys even when every token file is configured.
  it('leaves the Janissary-process-only keys out even when they are configured', () => {
    expect(agentCredentialEnv({ tavily: 't', tinyfish: 'tf', elevenlabs: 'el' })).toEqual({});
  });

  it('leaves the GitHub token and its config redirect out', () => {
    const env = agentCredentialEnv({ github: 'gh', opencode: 'o' });

    expect(env).toEqual({ OPENCODE_API_KEY: 'o' });
    expect(env).not.toHaveProperty('GH_TOKEN');
    expect(env).not.toHaveProperty('GH_CONFIG_DIR');
  });

  it('adds nothing when no token is configured', () => {
    expect(agentCredentialEnv({})).toEqual({});
  });
});

describe('workspace credentials', () => {
  const workspaceDir = path.join(process.cwd(), 'temp', 'workspace credentials');

  it('hands a workspaced spawn every spawned credential but no Janissary-process-only key', () => {
    const env = workspaceEnv(`${workspaceDir}.tmp`, {
      github: 'gh', claude: 'c', opencode: 'o', kilo: 'k', gemini: 'g', tavily: 't', tinyfish: 'tf',
      elevenlabs: 'el',
    });

    expect(env.GH_TOKEN).toBe('gh');
    expect(env.CLAUDE_CODE_OAUTH_TOKEN).toBe('c');
    expect(env.OPENCODE_API_KEY).toBe('o');
    expect(env.KILO_API_KEY).toBe('k');
    expect(env.GEMINI_API_KEY).toBe('g');
    expect(env.GOOGLE_GENERATIVE_AI_API_KEY).toBe('g');
    expect(env).not.toHaveProperty('TAVILY_API_KEY');
    expect(env).not.toHaveProperty('TINYFISH_API_KEY');
    expect(env).not.toHaveProperty('ELEVENLABS_API_KEY');
  });

  it('adds no search key from a configured token on the pass-through path', () => {
    const env = withWorkspaceCredentials(
      { PATH: '/usr/bin' }, { workspaceDir, tokens: { tavily: 't', tinyfish: 'tf' } },
    );

    expect(env).not.toHaveProperty('TAVILY_API_KEY');
    expect(env).not.toHaveProperty('TINYFISH_API_KEY');
  });

  // The pass-through path scrubs nothing else, so this is the one place a credential only the
  // janissary process reads has to be removed by hand.
  it('drops an ambient Janissary-process-only key from a pass-through spawn and keeps the rest of the environment', () => {
    const env = withWorkspaceCredentials(
      {
        PATH: '/usr/bin', TAVILY_API_KEY: 'ambient', TINYFISH_API_KEY: 'ambient',
        ELEVENLABS_API_KEY: 'ambient', NPM_TOKEN: 'keep',
      },
      { workspaceDir, tokens: { opencode: 'o' } },
    );

    expect(env.OPENCODE_API_KEY).toBe('o');
    expect(env.NPM_TOKEN).toBe('keep');
    expect(env.PATH).toBe('/usr/bin');
    expect(env).not.toHaveProperty('TAVILY_API_KEY');
    expect(env).not.toHaveProperty('TINYFISH_API_KEY');
    expect(env).not.toHaveProperty('ELEVENLABS_API_KEY');
  });
});

describe('spawn path environment', () => {
  let savedDemos: ReturnType<typeof getConfig>['demos'];

  beforeEach(() => {
    savedDemos = getConfig().demos;
    delete getConfig().demos;
    const previous = { ...workspaceDirectories };
    Object.assign(workspaceDirectories, { root: '', workspace: '' });
    return () => { Object.assign(workspaceDirectories, previous); };
  });

  afterEach(() => {
    if (savedDemos === undefined) delete getConfig().demos;
    else getConfig().demos = savedDemos;
  });

  it('uses the current directory before project initialization', () => {
    expect(withJanissaryHome({})).toEqual({
      janissary: janissaryRoot(),
      root: process.cwd(),
      workspace: path.join(process.cwd(), '.janissary', 'workspace'),
      PATH: `${path.join(janissaryRoot(), 'bin')}:/usr/bin:/bin`,
    });
  });

  it('puts the install bin/ first on PATH, keeping the rest in order without repeating it', () => {
    const bin = path.join(janissaryRoot(), 'bin');
    expect(withJanissaryHome({ PATH: '/opt/bin:/usr/bin' }).PATH).toBe(`${bin}:/opt/bin:/usr/bin`);
    expect(withJanissaryHome({ PATH: `/opt/bin:${bin}:/usr/bin` }).PATH).toBe(`${bin}:/opt/bin:/usr/bin`);
    expect(withJanissaryHome(withJanissaryHome({ PATH: '/usr/bin' })).PATH).toBe(`${bin}:/usr/bin`);
  });

  it('puts the install bin/ first for an unconfined spawn and a sandboxed one', () => {
    const bin = path.join(janissaryRoot(), 'bin');
    expect(sandboxSpawn({}, 'serve-web', [], { PATH: '/usr/bin' }).env.PATH).toBe(`${bin}:/usr/bin`);
    const confined = confinedHarnessSpawn({}, path.join(process.cwd(), 'temp', 'path-clone'), 'serve-web', [], { PATH: '/usr/bin' });
    expect(confined.env.PATH).toBe(`${bin}:/usr/bin`);
  });

  it('overrides inherited paths with initialized project paths and preserves other entries', () => {
    const project = path.join(process.cwd(), 'temp', 'path environment project');
    initWorkspaceDir(project);
    const env = { janissary: '/old/install', root: '/old/project', workspace: '/old/clones', PATH: '/usr/bin' };

    expect(withJanissaryHome(env)).toEqual({
      janissary: janissaryRoot(), root: project, workspace: path.join(project, '.janissary', 'workspace'),
      PATH: `${path.join(janissaryRoot(), 'bin')}:/usr/bin`,
    });
    expect(env.root).toBe('/old/project');
  });

  it('uses the new host project after workspace directories are reinitialized', () => {
    initWorkspaceDir('/local/project');
    initWorkspaceDir('/remote/project');

    expect(withJanissaryHome({ root: '/local/project' })).toEqual({
      janissary: janissaryRoot(), root: '/remote/project', workspace: '/remote/project/.janissary/workspace',
      PATH: `${path.join(janissaryRoot(), 'bin')}:/usr/bin:/bin`,
    });
  });

  it('sets JANISSARY_DEMOS_REPOSITORY from a valid demos setting, keeping unrelated entries and PATH', () => {
    getConfig().demos = { repository: 'Owner/Name' };
    const bin = path.join(janissaryRoot(), 'bin');

    expect(withJanissaryHome({ PATH: '/usr/bin', OTHER: 'keep' })).toEqual({
      janissary: janissaryRoot(), root: process.cwd(),
      workspace: path.join(process.cwd(), '.janissary', 'workspace'),
      PATH: `${bin}:/usr/bin`, OTHER: 'keep', JANISSARY_DEMOS_REPOSITORY: 'Owner/Name',
    });
  });

  it('lets a valid demos setting override a stale inherited JANISSARY_DEMOS_REPOSITORY', () => {
    getConfig().demos = { repository: 'owner/name' };

    expect(withJanissaryHome({ JANISSARY_DEMOS_REPOSITORY: 'stale/demo' }).JANISSARY_DEMOS_REPOSITORY)
      .toBe('owner/name');
  });

  it('removes an inherited JANISSARY_DEMOS_REPOSITORY when no valid setting is loaded, without mutating the input', () => {
    const env = { PATH: '/usr/bin', OTHER: 'keep', JANISSARY_DEMOS_REPOSITORY: 'stale/demo' };
    const bin = path.join(janissaryRoot(), 'bin');

    const result = withJanissaryHome(env);

    expect(result).toEqual({
      janissary: janissaryRoot(), root: process.cwd(),
      workspace: path.join(process.cwd(), '.janissary', 'workspace'),
      PATH: `${bin}:/usr/bin`, OTHER: 'keep',
    });
    expect(result).not.toHaveProperty('JANISSARY_DEMOS_REPOSITORY');
    expect(env).toEqual({ PATH: '/usr/bin', OTHER: 'keep', JANISSARY_DEMOS_REPOSITORY: 'stale/demo' });
  });
});

// The install bin/ heads every spawn's PATH, so whatever it holds shadows the system's copy.
describe('install bin/', () => {
  const declared = (JSON.parse(readFileSync(path.join(janissaryRoot(), 'package.json'), 'utf8')) as {
    bin: Record<string, string>;
  }).bin;

  it('holds no executable in the install bin/ that is not a declared package bin entry', () => {
    const bin = path.join(janissaryRoot(), 'bin');
    const executables = readdirSync(bin)
      .map((name) => path.join(bin, name))
      .filter((file) => statSync(file).isFile() && (statSync(file).mode & 0o111) !== 0);
    const targets = new Set(Object.values(declared).map((target) => path.resolve(janissaryRoot(), target)));

    expect(executables.filter((file) => !targets.has(file))).toEqual([]);
  });

  it('declares no package bin entry under a common system command\'s name', () => {
    const system = new Set(['git', 'node', 'npm', 'npx', 'sh', 'bash', 'zsh', 'env', 'ls', 'python3']);
    expect(Object.keys(declared).filter((name) => system.has(name))).toEqual([]);
  });
});
