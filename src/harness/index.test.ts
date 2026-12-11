import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { HARNESS_NAMES, buildHarnessCommand } from './index.js';
import { parseHarnessCommand } from './command-parse.js';

const CODEX_NO_DAEMON_PROBE = '$(codex --help 2>/dev/null | grep -q -e --no-daemon && echo --no-daemon)';
const OPENCODE_STANDALONE_PROBE = '$(opencode --help 2>/dev/null | grep -q -e --standalone && echo --standalone)';

describe('parseHarnessCommand', () => {
  it('accepts valid harness names', () => {
    for (const name of HARNESS_NAMES) {
      const result = parseHarnessCommand(`harness ${name}`);
      expect('name' in result && result.name).toBe(name);
    }
  });

  it('is case-insensitive for the harness name', () => {
    const result = parseHarnessCommand('harness CLAUDE');
    expect('name' in result && result.name).toBe('claude');
  });

  it('returns an error for a missing name', () => {
    const result = parseHarnessCommand('harness');
    expect('error' in result).toBe(true);
    expect((result as { error: string }).error).toMatch(/Usage/i);
  });

  it('returns an error for an unknown harness name', () => {
    const result = parseHarnessCommand('harness gemini');
    expect('error' in result).toBe(true);
    expect((result as { error: string }).error).toMatch(/Unknown harness/);
    expect((result as { error: string }).error).toMatch('gemini');
  });

  it('recognizes the capture subcommand with a target label', () => {
    const result = parseHarnessCommand('harness capture claude');
    expect('capture' in result && result.capture).toBe(true);
    expect('label' in result && result.label).toBe('claude');
  });

  it('is case-insensitive for the capture keyword but preserves the label case', () => {
    const result = parseHarnessCommand('harness CAPTURE MyTab');
    expect('capture' in result && result.capture).toBe(true);
    expect('label' in result && result.label).toBe('MyTab');
  });

  it('returns a usage error for capture with no label', () => {
    const result = parseHarnessCommand('harness capture');
    expect('error' in result).toBe(true);
    expect((result as { error: string }).error).toBe(String.raw`Usage: harness capture \<name\>.`);
  });

  it('never treats capture as an unknown harness name', () => {
    const result = parseHarnessCommand('harness capture x');
    expect('error' in result).toBe(false);
    expect('name' in result).toBe(false);
  });

  it('recognizes the transcript subcommand with a target label', () => {
    const result = parseHarnessCommand('harness transcript claude');
    expect('transcript' in result && result.transcript).toBe(true);
    expect('label' in result && result.label).toBe('claude');
  });

  it('is case-insensitive for the transcript keyword but preserves the label case', () => {
    const result = parseHarnessCommand('harness TRANSCRIPT MyTab');
    expect('transcript' in result && result.transcript).toBe(true);
    expect('label' in result && result.label).toBe('MyTab');
  });

  it('returns a usage error for transcript with no label', () => {
    const result = parseHarnessCommand('harness transcript');
    expect('error' in result).toBe(true);
    expect((result as { error: string }).error).toBe(String.raw`Usage: harness transcript \<name\>.`);
  });

  it('never treats transcript as an unknown harness name', () => {
    const result = parseHarnessCommand('harness transcript x');
    expect('error' in result).toBe(false);
    expect('name' in result).toBe(false);
  });

  it('ignores unrecognized extra arguments after the name', () => {
    const result = parseHarnessCommand('harness claude --some-flag');
    expect('name' in result && result.name).toBe('claude');
  });

  it('sets workspace true with -w flag', () => {
    const result = parseHarnessCommand('harness claude -w');
    expect('name' in result && result.name).toBe('claude');
    expect('workspace' in result && (result as { workspace: boolean }).workspace).toBe(true);
  });

  it('sets workspace true with --workspace flag', () => {
    const result = parseHarnessCommand('harness claude --workspace');
    expect('name' in result && result.name).toBe('claude');
    expect('workspace' in result && (result as { workspace: boolean }).workspace).toBe(true);
  });

  it('sets workspace true when no flag is given', () => {
    const result = parseHarnessCommand('harness claude');
    expect('workspace' in result && (result as { workspace: boolean }).workspace).toBe(true);
  });

  it('sets offline true with --offline flag', () => {
    const result = parseHarnessCommand('harness claude -w --offline');
    expect('offline' in result && (result as { offline: boolean }).offline).toBe(true);
  });

  it('sets offline false when no flag is given', () => {
    const result = parseHarnessCommand('harness claude');
    expect('offline' in result && (result as { offline: boolean }).offline).toBe(false);
  });

  it('sets a custom label with `as <label>`', () => {
    const result = parseHarnessCommand('harness opencode as quality');
    expect('name' in result && result.name).toBe('opencode');
    expect('label' in result && result.label).toBe('quality');
  });

  it('leaves label undefined when `as` is not given', () => {
    const result = parseHarnessCommand('harness claude');
    expect('name' in result && result.label).toBeUndefined();
  });

  it('combines `as <label>` with `-w`', () => {
    const result = parseHarnessCommand('harness opencode as quality -w');
    expect('label' in result && result.label).toBe('quality');
    expect('workspace' in result && (result as { workspace: boolean }).workspace).toBe(true);
  });

  it('returns an error when `as` has no label', () => {
    const result = parseHarnessCommand('harness claude as');
    expect('error' in result).toBe(true);
    expect((result as { error: string }).error).toMatch(/Usage/i);
  });

  it('sets autoApprove true with -y alongside -w', () => {
    const result = parseHarnessCommand('harness claude -w -y');
    expect('autoApprove' in result && (result as { autoApprove: boolean }).autoApprove).toBe(true);
  });

  it('sets autoApprove true with --yes in either flag order', () => {
    const result = parseHarnessCommand('harness claude --yes --workspace');
    expect('autoApprove' in result && (result as { autoApprove: boolean }).autoApprove).toBe(true);
  });

  it('sets autoApprove true for a plain workspaced launch', () => {
    const result = parseHarnessCommand('harness claude -w');
    expect('autoApprove' in result && (result as { autoApprove: boolean }).autoApprove).toBe(true);
  });

  it('sets autoApprove true with -y and no -w', () => {
    const result = parseHarnessCommand('harness claude -y');
    expect('autoApprove' in result && (result as { autoApprove: boolean }).autoApprove).toBe(true);
    expect('workspace' in result && (result as { workspace: boolean }).workspace).toBe(true);
  });

  it('sets autoApprove true with -y for codex', () => {
    const result = parseHarnessCommand('harness codex -y');
    expect('name' in result && result.name).toBe('codex');
    expect('autoApprove' in result && (result as { autoApprove: boolean }).autoApprove).toBe(true);
  });

  it('sets autoApprove true with --yes for codex alongside -w', () => {
    const result = parseHarnessCommand('harness codex -w --yes');
    expect('autoApprove' in result && (result as { autoApprove: boolean }).autoApprove).toBe(true);
  });

  it('sets autoApprove true with -y for opencode alongside -w', () => {
    const result = parseHarnessCommand('harness opencode -w -y');
    expect('autoApprove' in result && (result as { autoApprove: boolean }).autoApprove).toBe(true);
  });

  it('sets autoApprove true with --yes for opencode with no other flags', () => {
    const result = parseHarnessCommand('harness opencode --yes');
    expect('autoApprove' in result && (result as { autoApprove: boolean }).autoApprove).toBe(true);
  });

  it('combines -y with `as <label>` and -w', () => {
    const result = parseHarnessCommand('harness claude as review -w -y');
    expect('label' in result && result.label).toBe('review');
    expect('autoApprove' in result && (result as { autoApprove: boolean }).autoApprove).toBe(true);
  });

  it('does not disturb --offline parsing', () => {
    const result = parseHarnessCommand('harness claude -w -y --offline');
    expect('offline' in result && (result as { offline: boolean }).offline).toBe(true);
    expect('autoApprove' in result && (result as { autoApprove: boolean }).autoApprove).toBe(true);
  });

  it('parses --model <value>', () => {
    const result = parseHarnessCommand('harness opencode --model opencode-go/deepseek-v4-pro');
    expect('model' in result && (result as { model?: string }).model).toBe('opencode-go/deepseek-v4-pro');
  });

  it('parses --effort <value>', () => {
    const result = parseHarnessCommand('harness claude --effort high');
    expect('effort' in result && (result as { effort?: string }).effort).toBe('high');
  });

  it('parses --model and --effort together', () => {
    const result = parseHarnessCommand('harness opencode --model opencode-go/deepseek-v4-pro --effort high');
    expect('model' in result && (result as { model?: string }).model).toBe('opencode-go/deepseek-v4-pro');
    expect('effort' in result && (result as { effort?: string }).effort).toBe('high');
  });

  it('parses --model and --effort in any order relative to other flags', () => {
    const result = parseHarnessCommand('harness opencode -w --effort high as quality --model opencode-go/deepseek-v4-pro');
    expect('model' in result && (result as { model?: string }).model).toBe('opencode-go/deepseek-v4-pro');
    expect('effort' in result && (result as { effort?: string }).effort).toBe('high');
    expect('label' in result && result.label).toBe('quality');
    expect('workspace' in result && (result as { workspace: boolean }).workspace).toBe(true);
  });

  it('returns a usage error for --model with no value', () => {
    const result = parseHarnessCommand('harness claude --model');
    expect('error' in result).toBe(true);
    expect((result as { error: string }).error).toMatch(/Usage/i);
  });

  it('returns a usage error for --effort with no value', () => {
    const result = parseHarnessCommand('harness claude --effort');
    expect('error' in result).toBe(true);
    expect((result as { error: string }).error).toMatch(/Usage/i);
  });

  it('leaves model and effort undefined when not given', () => {
    const result = parseHarnessCommand('harness claude');
    expect('model' in result && result.model).toBeUndefined();
    expect('effort' in result && result.effort).toBeUndefined();
  });

  it('extracts the prompt after `with`', () => {
    const result = parseHarnessCommand('harness claude with fix the failing tests');
    expect('name' in result && result.name).toBe('claude');
    expect('prompt' in result && result.prompt).toBe('fix the failing tests');
  });

  it('preserves internal spacing in the prompt verbatim', () => {
    const result = parseHarnessCommand('harness claude with add   two  spaces');
    expect('prompt' in result && result.prompt).toBe('add   two  spaces');
  });

  it('combines `with` with `as <label>`, --model, and -w before the clause', () => {
    const result = parseHarnessCommand('harness claude as review -w --model sonnet with ship it now');
    expect('label' in result && result.label).toBe('review');
    expect('workspace' in result && (result as { workspace: boolean }).workspace).toBe(true);
    expect('model' in result && (result as { model?: string }).model).toBe('sonnet');
    expect('prompt' in result && result.prompt).toBe('ship it now');
  });

  it('does not scan options that appear inside the prompt', () => {
    const result = parseHarnessCommand('harness claude with add a -w flag as needed');
    expect('workspace' in result && (result as { workspace: boolean }).workspace).toBe(true);
    expect('name' in result && result.label).toBeUndefined();
    expect('prompt' in result && result.prompt).toBe('add a -w flag as needed');
  });

  it('returns a usage error for `with` with no following text', () => {
    const result = parseHarnessCommand('harness claude with');
    expect('error' in result).toBe(true);
    expect((result as { error: string }).error).toMatch(/Usage/i);
  });

  it('leaves prompt undefined when no `with` clause is given', () => {
    const result = parseHarnessCommand('harness claude');
    expect('name' in result && result.prompt).toBeUndefined();
  });

  it('does not match `with` as a substring of another word', () => {
    const result = parseHarnessCommand('harness claude as within');
    expect('label' in result && result.label).toBe('within');
    expect('name' in result && result.prompt).toBeUndefined();
  });
});

describe('buildHarnessCommand', () => {
  it('returns just the binary when no model is given', () => {
    expect(buildHarnessCommand('claude')).toBe('claude');
  });

  it('probes opencode for --standalone even with no model or effort', () => {
    expect(buildHarnessCommand('opencode')).toBe(`opencode ${OPENCODE_STANDALONE_PROBE}`);
  });

  it('appends a quoted --model flag when a model is given', () => {
    expect(buildHarnessCommand('codex', 'gpt-5')).toBe(`codex ${CODEX_NO_DAEMON_PROBE} --model 'gpt-5'`);
  });

  it('gives opencode its model through its inline config instead of a --model flag', () => {
    expect(buildHarnessCommand('opencode', 'opencode-go/deepseek-v4-pro')).toBe(
      `OPENCODE_CONFIG_CONTENT='{"model":"opencode-go/deepseek-v4-pro"}' opencode ${OPENCODE_STANDALONE_PROBE}`,
    );
  });

  it('safely quotes a model value containing a single quote', () => {
    expect(buildHarnessCommand('claude', "a'b")).toBe(String.raw`claude --model 'a'\''b'`);
  });

  it('appends claude\'s --effort flag when given, with no model', () => {
    expect(buildHarnessCommand('claude', undefined, 'high')).toBe("claude --effort 'high'");
  });

  it('translates effort to codex\'s reasoning-effort config override', () => {
    expect(buildHarnessCommand('codex', undefined, 'high')).toBe(`codex ${CODEX_NO_DAEMON_PROBE} -c 'model_reasoning_effort=high'`);
  });

  it('appends both --model and codex\'s effort override when both are given', () => {
    expect(buildHarnessCommand('codex', 'gpt-5', 'high')).toBe(
      `codex ${CODEX_NO_DAEMON_PROBE} --model 'gpt-5' -c 'model_reasoning_effort=high'`,
    );
  });

  it('probes codex for --no-daemon even with no model or effort', () => {
    expect(buildHarnessCommand('codex')).toBe(`codex ${CODEX_NO_DAEMON_PROBE}`);
  });

  it('gives opencode its effort as the model variant in its inline config', () => {
    expect(buildHarnessCommand('opencode', 'opencode-go/deepseek-v4-pro', 'high')).toBe(
      `OPENCODE_CONFIG_CONTENT='{"model":"opencode-go/deepseek-v4-pro#high"}' opencode ${OPENCODE_STANDALONE_PROBE}`,
    );
  });

  // OpenCode's effort is a model variant, never a launch flag, so a variant name can never reach the
  // binary as an argument.
  it('never passes an opencode effort or model as a command-line flag', () => {
    const command = buildHarnessCommand('opencode', 'opencode-go/deepseek-v4-pro', 'max');
    expect(command).not.toContain('--effort');
    expect(command).not.toContain('--model');
  });

  it('attaches a delegated opencode launch to its created session', () => {
    expect(buildHarnessCommand('opencode', 'opencode/big-pickle', 'high', { session: 'ses-created-1' })).toBe(
      `OPENCODE_CONFIG_CONTENT='{"model":"opencode/big-pickle#high"}' opencode ${OPENCODE_STANDALONE_PROBE} -s 'ses-created-1'`,
    );
  });

  it('drops an opencode effort that names no model, which no config can express', () => {
    expect(buildHarnessCommand('opencode', undefined, 'high')).toBe(`opencode ${OPENCODE_STANDALONE_PROBE}`);
  });
});

// The env assignment a built opencode command exports, read back through real shells by a fake
// opencode that prints its config, so the JSON survives the shell's quoting intact.
describe('buildHarnessCommand opencode config export', () => {
  const shells = ['/bin/sh', '/bin/bash', '/bin/zsh'].filter((shell) => existsSync(shell));
  let binDir: string;

  beforeAll(() => {
    binDir = mkdtempSync(path.join(tmpdir(), 'fake-opencode-config-'));
    const fake = path.join(binDir, 'opencode');
    writeFileSync(fake, '#!/bin/sh\nif [ "$1" = "--help" ]; then exit 0; fi\nprintf \'%s\' "$OPENCODE_CONFIG_CONTENT"\n');
    chmodSync(fake, 0o755);
  });

  afterAll(() => { rmSync(binDir, { recursive: true, force: true }); });

  it.each(shells)('exports the model, variant and MCP server in one config (%s)', (shell) => {
    const output = execFileSync(shell, ['-c', buildHarnessCommand('opencode', 'opencode-go/deepseek-v4-pro', 'high', { mcp: true })], {
      env: { PATH: `${binDir}:/usr/bin:/bin` },
      encoding: 'utf8',
    });
    const config = JSON.parse(output) as { model: string; mcp: { servers: Record<string, unknown> } };
    expect(config.model).toBe('opencode-go/deepseek-v4-pro#high');
    expect(Object.keys(config.mcp.servers)).toEqual(['janissary']);
  });
});

// Each probed harness: the flag its probe looks for, help text from a release with and without it,
// and the arguments a `buildHarnessCommand(name, model, 'high')` launch passes after the flag.
const PROBES = [
  {
    name: 'codex',
    model: 'gpt-5',
    flag: '--no-daemon',
    withFlag: 'Options:\n      --no-daemon\n          Run without the shared background server',
    withoutFlag: 'Options:\n      --no-alt-screen\n          Disable alternate screen mode',
    rest: ['--model', 'gpt-5', '-c', 'model_reasoning_effort=high'],
  },
  {
    name: 'opencode',
    model: 'opencode-go/deepseek-v4-pro',
    flag: '--standalone',
    withFlag: 'FLAGS\n  --standalone            Run with a private server instead of the background service',
    withoutFlag: 'Options:\n  --port      port to listen on',
    rest: [],
  },
];

// Runs each built command through real shells with a fake binary of the same name first on PATH:
// `--help` prints HELP_TEXT, anything else echoes its arguments one per line, so the output is
// exactly the argv the real launch would receive.
describe.each(PROBES)('buildHarnessCommand $name $flag probe', ({ name, model, flag, withFlag, withoutFlag, rest }) => {
  const shells = ['/bin/sh', '/bin/bash', '/bin/zsh'].filter((shell) => existsSync(shell));
  let binDir: string;

  beforeAll(() => {
    binDir = mkdtempSync(path.join(tmpdir(), `fake-${name}-`));
    const fake = path.join(binDir, name);
    writeFileSync(fake, '#!/bin/sh\nif [ "$1" = "--help" ]; then printf \'%s\\n\' "$HELP_TEXT"; exit 0; fi\nif [ $# -gt 0 ]; then printf \'%s\\n\' "$@"; fi\n');
    chmodSync(fake, 0o755);
  });

  afterAll(() => { rmSync(binDir, { recursive: true, force: true }); });

  function launchArgs(shell: string, helpText: string): string[] {
    const output = execFileSync(shell, ['-c', buildHarnessCommand(name, model, 'high')], {
      env: { PATH: `${binDir}:/usr/bin:/bin`, HELP_TEXT: helpText },
      encoding: 'utf8',
    });
    return output.split('\n').slice(0, -1);
  }

  it.each(shells)(`passes ${flag} when the installed ${name} supports it (%s)`, (shell) => {
    expect(launchArgs(shell, withFlag)).toEqual([flag, ...rest]);
  });

  it.each(shells)(`adds no argument for an older ${name} without the flag (%s)`, (shell) => {
    expect(launchArgs(shell, withoutFlag)).toEqual(rest);
  });
});
