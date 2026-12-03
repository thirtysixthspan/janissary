import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir, homedir } from 'node:os';
import path from 'node:path';
import { loadConfig } from '../config.js';
import * as installation from '../janissary-root.js';
import { sandboxAvailable, sandboxSpawn } from './index.js';

const { janissaryRoot } = installation;

describe.skipIf(!sandboxAvailable())('sandboxSpawn — live sandbox-exec integration (darwin only)', () => {
  let workspaceDir: string;
  let tmpDir: string;

  beforeEach(() => {
    loadConfig(mkdtempSync(path.join(tmpdir(), 'sandbox-cfg-')));
    workspaceDir = mkdtempSync(path.join(tmpdir(), 'sandbox-ws-'));
    tmpDir = `${workspaceDir}.tmp`;
    mkdirSync(tmpDir, { recursive: true });
  });

  afterEach(() => {
    rmSync(workspaceDir, { recursive: true, force: true });
    rmSync(tmpDir, { recursive: true, force: true });
  });

  const runSandboxed = (script: string): { status: number } => {
    const scriptPath = path.join(workspaceDir, 'run.sh');
    writeFileSync(scriptPath, `#!/bin/sh\n${script}\n`, { mode: 0o755 });
    const { command, args, env } = sandboxSpawn({ workspaceDir }, scriptPath, []);
    try {
      execFileSync(command, args, { cwd: workspaceDir, env: env as NodeJS.ProcessEnv, stdio: 'pipe' });
      return { status: 0 };
    } catch (error) {
      const status = (error as { status?: number }).status ?? 1;
      return { status };
    }
  };

  it('allows writing inside the workspace and its TMPDIR', () => {
    const result = runSandboxed(`echo hi > "${workspaceDir}/ok.txt" && echo hi > "${tmpDir}/ok.txt"`);
    expect(result.status).toBe(0);
    expect(existsSync(path.join(workspaceDir, 'ok.txt'))).toBe(true);
    expect(existsSync(path.join(tmpDir, 'ok.txt'))).toBe(true);
  });

  it('denies writing outside the workspace', () => {
    const outside = mkdtempSync(path.join(tmpdir(), 'sandbox-outside-'));
    const result = runSandboxed(`echo escape > "${outside}/bad.txt"`);
    expect(result.status).not.toBe(0);
    expect(existsSync(path.join(outside, 'bad.txt'))).toBe(false);
    rmSync(outside, { recursive: true, force: true });
  });

  it('allows reading any package.json under $HOME at any depth, but nothing else', () => {
    // A fake ancestor chain laid out the way production nests workspaces, two levels deep —
    // <grandparent>/<parent-repo>/.janissary/workspace/<name> — since cosmiconfig-based tools
    // (eslint, prettier, postcss) and Node's own module resolution walk arbitrarily
    // far up looking for package.json, not just one level. Must live under $HOME — that's the
    // only region denied by default, so a tmpdir-based tree would prove nothing.
    const grandparent = mkdtempSync(path.join(homedir(), '.janissary-sandbox-test-'));
    writeFileSync(path.join(grandparent, 'package.json'), '{"name":"grandparent"}');
    writeFileSync(path.join(grandparent, 'secrets.txt'), 'deny me');
    const repoRoot = path.join(grandparent, 'repo');
    mkdirSync(path.join(repoRoot, '.git'), { recursive: true });
    writeFileSync(path.join(repoRoot, 'package.json'), '{"name":"parent"}');
    const nestedWorkspace = path.join(repoRoot, '.janissary', 'workspace', 'ws');
    mkdirSync(nestedWorkspace, { recursive: true });
    mkdirSync(`${nestedWorkspace}.tmp`, { recursive: true });

    const run = (script: string): boolean => {
      const scriptPath = path.join(nestedWorkspace, 'run.sh');
      writeFileSync(scriptPath, `#!/bin/sh\n${script}\n`, { mode: 0o755 });
      const { command, args, env } = sandboxSpawn({ workspaceDir: nestedWorkspace }, scriptPath, []);
      try {
        execFileSync(command, args, { cwd: nestedWorkspace, env: env as NodeJS.ProcessEnv, stdio: 'pipe' });
        return true;
      } catch {
        return false;
      }
    };

    expect(run(`cat "${repoRoot}/package.json"`)).toBe(true);
    expect(run(`cat "${grandparent}/package.json"`)).toBe(true);
    expect(run(`cat "${grandparent}/secrets.txt"`)).toBe(false);
    rmSync(grandparent, { recursive: true, force: true });
  });

  // The whole point of the carve-in: the task picker inserts an execute command naming
  // $janissary/ai/tasks/ for a built-in task, and an installation under $HOME — a global npm prefix,
  // or a development checkout — would otherwise hand the agent a file it cannot open. The negative
  // half is asserted only when the installation actually sits under $HOME; anywhere else the broad
  // read allow covers it and there is no deny to observe.
  it('reads a task file under the install\'s ai/ directory, but nothing else in the install', () => {
    const scratch = path.join(process.cwd(), 'temp');
    mkdirSync(scratch, { recursive: true });
    const root = mkdtempSync(path.join(scratch, 'sandbox-install-'));
    const aiDir = path.join(root, 'ai');
    const aiPath = vi.spyOn(installation, 'janissaryAiDir').mockReturnValue(aiDir);
    try {
      const taskFile = path.join(aiDir, 'tasks', 'example.md');
      const elsewhere = path.join(root, 'private.txt');
      mkdirSync(path.dirname(taskFile), { recursive: true });
      writeFileSync(taskFile, '# Example task');
      writeFileSync(elsewhere, 'Private installation file');

      expect(runSandboxed(`cat "${taskFile}"`).status).toBe(0);
      if (realpathSync(root).startsWith(`${realpathSync(homedir())}/`)) {
        expect(runSandboxed(`cat "${elsewhere}"`).status).not.toBe(0);
      }
    } finally {
      aiPath.mockRestore();
      rmSync(root, { recursive: true, force: true });
    }
  });

  // The other half of the same carve-in: the task file the agent just opened tells it to run
  // `$janissary/scripts/run.mjs`, which the same $HOME content deny would otherwise refuse.
  it('reads the script runner under the install\'s scripts/ directory', () => {
    const runner = path.join(janissaryRoot(), 'scripts', 'run.mjs');
    expect(existsSync(runner)).toBe(true);
    expect(runSandboxed(`cat "${runner}"`).status).toBe(0);
  });

  // The supply-chain gate that runner dispatches to reads its blocklist from the install's
  // security/ directory, which the same $HOME content deny would otherwise refuse.
  it('reads the blocklist under the install\'s security/ directory', () => {
    const blocklist = path.join(janissaryRoot(), 'security', 'known-malicious-packages.json');
    expect(existsSync(blocklist)).toBe(true);
    expect(runSandboxed(`cat "${blocklist}"`).status).toBe(0);
  });

  const adapterExecutable = path.join(janissaryRoot(), 'node_modules', '.bin', 'claude-agent-acp');
  const adapterEntry = realpathSync(adapterExecutable);
  const siblingAdapterFile = path.join(janissaryRoot(), 'node_modules', '@agentclientprotocol', 'codex-acp', 'dist', 'index.js');
  const installIsUnderHome = realpathSync(janissaryRoot()).startsWith(`${realpathSync(homedir())}${path.sep}`);

  it.skipIf(!installIsUnderHome || !existsSync(adapterExecutable) || !existsSync(siblingAdapterFile))(
    'loads a bundled role dependency while denying an unrelated sibling adapter',
    () => {
      const probePath = path.join(workspaceDir, 'adapter-read-probe.js');
      writeFileSync(probePath, [
        "const { createRequire } = require('node:module');",
        "const { readFileSync } = require('node:fs');",
        `const adapterRequire = createRequire(${JSON.stringify(adapterEntry)});`,
        "adapterRequire('zod').z.string().parse('allowed runtime dependency');",
        `try { readFileSync(${JSON.stringify(siblingAdapterFile)}); process.exit(3); } catch (error) {`,
        "  if (error.code !== 'EPERM') process.exit(4);",
        '}',
      ].join('\n'));
      const { command, args, env } = sandboxSpawn(
        { workspaceDir, selfBinaryHint: adapterExecutable }, process.execPath, [probePath],
      );
      expect(() => execFileSync(command, args, { cwd: workspaceDir, env: env as NodeJS.ProcessEnv, stdio: 'pipe' }))
        .not.toThrow();
    },
  );

  it('a non-secret $HOME read outside any carve-in reports EPERM, not ENOENT', () => {
    // Directory-listing-based resolvers (esbuild, notably) walk ancestor directories under $HOME
    // while resolving an entry point; those directories genuinely exist (metadata is allowed
    // throughout $HOME), so denying their content read as ENOENT would falsely claim the directory
    // doesn't exist and break that resolution (this regressed real `npm test` runs inside a
    // workspace — see git history — before being reverted). EPERM carries no such false signal.
    const outside = mkdtempSync(path.join(homedir(), '.janissary-sandbox-test-'));
    writeFileSync(path.join(outside, 'ordinary.txt'), 'deny me, but say so honestly');
    const scriptPath = path.join(workspaceDir, 'run.sh');
    writeFileSync(scriptPath, `#!/bin/sh\ncat "${path.join(outside, 'ordinary.txt')}"\n`, { mode: 0o755 });
    const { command, args, env } = sandboxSpawn({ workspaceDir }, scriptPath, []);
    try {
      execFileSync(command, args, { cwd: workspaceDir, env: env as NodeJS.ProcessEnv, stdio: 'pipe' });
      expect.unreachable('expected the read to be denied');
    } catch (error) {
      const stderr = (error as { stderr?: Buffer }).stderr?.toString() ?? '';
      expect(stderr).toContain('Operation not permitted');
      expect(stderr).not.toContain('No such file or directory');
    }
    rmSync(outside, { recursive: true, force: true });
  });

  it('a denied secret path reports ENOENT, not EPERM', () => {
    // Unlike the general $HOME deny above, secret paths are individual files a resolver never
    // treats as a required ancestor of anything else, so there's no directory-existence lie in
    // play here — ENOENT is safe, and better secrecy (EPERM already confirms the path exists).
    // .terraform.d is a real SECRET_DENY_PATHS entry; confirmed absent on the test machine so this
    // is safe to create and remove without touching anything real.
    const secretDir = path.join(homedir(), '.terraform.d');
    expect(existsSync(secretDir)).toBe(false);
    mkdirSync(secretDir);
    writeFileSync(path.join(secretDir, 'credentials.tfrc.json'), '{"token":"deny me"}');
    const scriptPath = path.join(workspaceDir, 'run.sh');
    writeFileSync(scriptPath, `#!/bin/sh\ncat "${path.join(secretDir, 'credentials.tfrc.json')}"\n`, { mode: 0o755 });
    const { command, args, env } = sandboxSpawn({ workspaceDir }, scriptPath, []);
    try {
      execFileSync(command, args, { cwd: workspaceDir, env: env as NodeJS.ProcessEnv, stdio: 'pipe' });
      expect.unreachable('expected the read to be denied');
    } catch (error) {
      const stderr = (error as { stderr?: Buffer }).stderr?.toString() ?? '';
      expect(stderr).toContain('No such file or directory');
      expect(stderr).not.toContain('Operation not permitted');
    } finally {
      rmSync(secretDir, { recursive: true, force: true });
    }
  });

  it('lists ~/.claude (opendir) but still denies reading a non-carved-in file inside it', () => {
    // .claude/settings.json is carved into HOME_READ_CARVEINS, but opening a *directory* node for
    // listing is a separate Seatbelt operation from opening a file at a known path — this proves
    // both: `.claude` itself is listable (HOME_READ_LISTING_DIRS), and that doesn't widen into
    // reading arbitrary files inside it that aren't otherwise carved in.
    const claudeDir = path.join(homedir(), '.claude');
    const uncarvedFile = path.join(claudeDir, `sandbox-test-uncarved-${Date.now()}.txt`);
    writeFileSync(uncarvedFile, 'not carved in, should stay denied');
    const scriptPath = path.join(workspaceDir, 'run.sh');
    writeFileSync(
      scriptPath,
      `#!/bin/sh\nls "${claudeDir}" >/dev/null && cat "${path.join(claudeDir, 'settings.json')}" >/dev/null && cat "${uncarvedFile}"\n`,
      { mode: 0o755 },
    );
    const { command, args, env } = sandboxSpawn({ workspaceDir }, scriptPath, []);
    try {
      execFileSync(command, args, { cwd: workspaceDir, env: env as NodeJS.ProcessEnv, stdio: 'pipe' });
      expect.unreachable('expected the uncarved file read to be denied');
    } catch (error) {
      const stderr = (error as { stderr?: Buffer }).stderr?.toString() ?? '';
      expect(stderr).toContain('Operation not permitted');
    } finally {
      rmSync(uncarvedFile, { force: true });
    }
  });

  // opencode's credential store is the one secret path that sits inside a write carve-out
  // (`.local/share/opencode`, which its session database and logs need), so unlike every other
  // entry in SECRET_DENY_PATHS these two denies are doing real work against an allow that would
  // otherwise match. Both probes are non-destructive: the read is a `cat`, and the write is a
  // `touch`, which changes only mtime even in the failure case where the deny does not hold.
  const opencodeAuth = path.join(homedir(), '.local/share/opencode/auth.json');

  it.skipIf(!existsSync(opencodeAuth))('reports opencode\'s credential file as absent, not denied', () => {
    const scriptPath = path.join(workspaceDir, 'run.sh');
    writeFileSync(scriptPath, `#!/bin/sh\ncat "${opencodeAuth}"\n`, { mode: 0o755 });
    const { command, args, env } = sandboxSpawn({ workspaceDir }, scriptPath, []);
    try {
      execFileSync(command, args, { cwd: workspaceDir, env: env as NodeJS.ProcessEnv, stdio: 'pipe' });
      expect.unreachable('expected the credential read to be denied');
    } catch (error) {
      const stderr = (error as { stderr?: Buffer }).stderr?.toString() ?? '';
      expect(stderr).toContain('No such file or directory');
      expect(stderr).not.toContain('Operation not permitted');
    }
  });

  it.skipIf(!existsSync(opencodeAuth))('denies writing opencode\'s credential file while its directory stays writable', () => {
    const sibling = path.join(homedir(), '.local/share/opencode', `sandbox-test-${Date.now()}.tmp`);
    const scriptPath = path.join(workspaceDir, 'run.sh');
    writeFileSync(scriptPath, `#!/bin/sh\ntouch "${sibling}" || exit 3\ntouch "${opencodeAuth}"\n`, { mode: 0o755 });
    const { command, args, env } = sandboxSpawn({ workspaceDir }, scriptPath, []);
    try {
      execFileSync(command, args, { cwd: workspaceDir, env: env as NodeJS.ProcessEnv, stdio: 'pipe' });
      expect.unreachable('expected the credential write to be denied');
    } catch (error) {
      const stderr = (error as { stderr?: Buffer }).stderr?.toString() ?? '';
      // Two ways this could pass without proving anything, both explicitly excluded: the profile
      // failing to apply at all (nesting sandbox-exec inside an already-sandboxed process), and the
      // sibling write failing, which would mean the carve-out broke rather than the deny working.
      expect(stderr).not.toContain('sandbox_apply');
      expect((error as { status?: number }).status).not.toBe(3);
      expect(stderr).toContain('Operation not permitted');
    } finally {
      rmSync(sibling, { force: true });
    }
  });

  it('denies exec of a script copied to /tmp', () => {
    const tmpScript = path.join('/tmp', `sandbox-exec-test-${Date.now()}.sh`);
    writeFileSync(tmpScript, '#!/bin/sh\necho ran\n', { mode: 0o755 });
    const { command, args } = sandboxSpawn({ workspaceDir }, tmpScript, []);
    expect(() => execFileSync(command, args, { cwd: workspaceDir, stdio: 'pipe' })).toThrow();
    rmSync(tmpScript, { force: true });
  });
});
