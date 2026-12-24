import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseHarnessCommand } from './command-parse.js';
import { supportsHarnessAutoApprove } from './auto-approve.js';
import { supportsHarnessAutoResume } from './auto-resume.js';
import type * as AutoApprove from './auto-approve.js';
import type * as AutoResume from './auto-resume.js';

// Every bundled harness has a gate detector, so the unsupported-harness refusal is reachable only by
// stubbing the support predicate; it otherwise passes through to the real gate table.
vi.mock('./auto-approve.js', async (importOriginal) => {
  const actual = await importOriginal<typeof AutoApprove>();
  return { ...actual, supportsHarnessAutoApprove: vi.fn(actual.supportsHarnessAutoApprove) };
});

vi.mock('./auto-resume.js', async (importOriginal) => {
  const actual = await importOriginal<typeof AutoResume>();
  return { ...actual, supportsHarnessAutoResume: vi.fn(actual.supportsHarnessAutoResume) };
});

afterEach(() => {
  vi.mocked(supportsHarnessAutoApprove).mockReset();
  vi.mocked(supportsHarnessAutoResume).mockReset();
});

// The helpers (findFlagValue, splitWithClause, parseHarnessFlags, parseLabelSubcommand) are
// module-private, so every branch is reached through the exported entry point.

describe('parseHarnessCommand — launch form', () => {
  it('defaults a supported harness to workspace, auto-approve, the e2e browser, and auto-resume where recognized', () => {
    expect(parseHarnessCommand('harness codex')).toEqual({
      name: 'codex',
      workspace: true,
      offline: false,
      autoApprove: true,
      browser: true,
      autoResume: true,
      mcp: true,
      memory: true,
    });
    expect(parseHarnessCommand('harness claude')).toEqual({
      name: 'claude',
      workspace: true,
      offline: false,
      autoApprove: true,
      browser: true,
      autoResume: false,
      mcp: true,
      memory: true,
    });
  });

  it('defaults opencode to workspace and auto-approve like the other harnesses', () => {
    expect(parseHarnessCommand('harness opencode')).toMatchObject({ workspace: true, autoApprove: true });
  });

  it('defaults opencode to auto-resume as well, and lets --no-auto-resume opt it out', () => {
    expect(parseHarnessCommand('harness opencode')).toMatchObject({ autoResume: true });
    expect(parseHarnessCommand('harness opencode --auto-resume')).toMatchObject({ autoResume: true });
    expect(parseHarnessCommand('harness opencode --no-auto-resume')).toMatchObject({ autoResume: false });
  });

  it('accepts -y for opencode and lets --no-auto-approve opt it out', () => {
    expect(parseHarnessCommand('harness opencode -y')).toMatchObject({ name: 'opencode', autoApprove: true });
    expect(parseHarnessCommand('harness opencode --no-auto-approve')).toMatchObject({ autoApprove: false });
  });

  it('defaults a harness without a gate detector to workspace without auto-approve', () => {
    vi.mocked(supportsHarnessAutoApprove).mockReturnValue(false);
    expect(parseHarnessCommand('harness opencode')).toMatchObject({ workspace: true, autoApprove: false });
  });

  it('accepts workspace and auto-approve opt-outs', () => {
    expect(parseHarnessCommand('harness claude --no-workspace --no-auto-approve')).toMatchObject({
      workspace: false, autoApprove: false,
    });
  });

  it('lets negative flags override positive flags', () => {
    expect(parseHarnessCommand('harness claude -w --no-workspace -y --no-auto-approve')).toMatchObject({
      workspace: false, autoApprove: false,
    });
  });

  it('accepts both spellings of the workspace flag', () => {
    expect(parseHarnessCommand('harness claude -w')).toMatchObject({ workspace: true });
    expect(parseHarnessCommand('harness claude --workspace')).toMatchObject({ workspace: true });
  });

  it('accepts both spellings of the auto-approve flag', () => {
    expect(parseHarnessCommand('harness claude -y')).toMatchObject({ autoApprove: true });
    expect(parseHarnessCommand('harness codex --yes')).toMatchObject({ autoApprove: true });
  });

  it('parses the --offline flag', () => {
    expect(parseHarnessCommand('harness claude -w --offline')).toMatchObject({ workspace: true, offline: true });
  });

  it('lower-cases the harness name', () => {
    expect(parseHarnessCommand('harness CLAUDE')).toMatchObject({ name: 'claude' });
  });

  it('parses --model and --effort values', () => {
    expect(parseHarnessCommand('harness claude --model opus --effort high')).toMatchObject({
      model: 'opus',
      effort: 'high',
    });
  });

  it('parses a trailing as <label>', () => {
    expect(parseHarnessCommand('harness claude as reviewer')).toMatchObject({ label: 'reviewer' });
  });

  it('parses a group name or ID alongside the existing clauses', () => {
    expect(parseHarnessCommand('harness codex in group Review as bot --model gpt-5 with inspect')).toMatchObject({
      group: 'Review', label: 'bot', model: 'gpt-5', prompt: 'inspect',
    });
    expect(parseHarnessCommand('harness claude --no-workspace in group 4')).toMatchObject({
      group: '4', workspace: false,
    });
  });

  it('parses every option together, in any order', () => {
    expect(parseHarnessCommand('harness codex --effort low as bot -y --offline -b --model gpt-5 -w')).toEqual({
      name: 'codex',
      workspace: true,
      offline: true,
      autoApprove: true,
      browser: true,
      autoResume: true,
      mcp: true,
      memory: true,
      model: 'gpt-5',
      effort: 'low',
      label: 'bot',
    });
  });
});

describe('parseHarnessCommand — -b/--browser/--no-browser', () => {
  it('defaults to true', () => {
    expect(parseHarnessCommand('harness claude')).toMatchObject({ browser: true });
  });

  it('turns the browser off with --no-browser, in any case', () => {
    expect(parseHarnessCommand('harness claude --no-browser')).toMatchObject({ browser: false });
    expect(parseHarnessCommand('harness claude --NO-BROWSER')).toMatchObject({ browser: false });
  });

  it('accepts both spellings of the confirming flag', () => {
    expect(parseHarnessCommand('harness claude -b')).toMatchObject({ browser: true });
    expect(parseHarnessCommand('harness claude --browser')).toMatchObject({ browser: true });
    expect(parseHarnessCommand('harness claude --BROWSER')).toMatchObject({ browser: true });
  });

  it('lets --no-browser override -b or --browser', () => {
    expect(parseHarnessCommand('harness claude -b --no-browser')).toMatchObject({ browser: false });
    expect(parseHarnessCommand('harness claude --no-browser --browser')).toMatchObject({ browser: false });
  });

  // Unlike -y, nothing here is harness-specific: every harness gets the same two variables, so there
  // is no rejection branch to exercise.
  it('is accepted for every harness with no rejection case', () => {
    for (const name of ['claude', 'codex', 'opencode']) {
      expect(parseHarnessCommand(`harness ${name} -b --no-auto-approve`)).toMatchObject({ name, browser: true });
    }
  });

  it('works with or without a workspace', () => {
    expect(parseHarnessCommand('harness claude -b --no-workspace')).toMatchObject({ browser: true, workspace: false });
    expect(parseHarnessCommand('harness claude -b -w')).toMatchObject({ browser: true, workspace: true });
  });

  // Deliberately contradictory and deliberately not rejected: both flags apply, and the offline
  // profile then denies the harness the network route to its own browser (see the plan's decision
  // 18 and `ai/guidelines/sandbox-e2e-browser.md`).
  it('parses cleanly alongside --offline', () => {
    expect(parseHarnessCommand('harness claude -b --offline')).toMatchObject({ browser: true, offline: true });
  });

  it('combines with the other flags and clauses in any order', () => {
    expect(parseHarnessCommand('harness claude -b on devbox as bot --model opus')).toMatchObject({
      browser: true, label: 'bot', model: 'opus', workspace: true,
    });
    expect(parseHarnessCommand('harness claude as bot --model opus -b')).toMatchObject({
      browser: true, label: 'bot', model: 'opus',
    });
  });

  // `--no-browser` inside the prompt is prompt text: the clause is split off before any option scanning.
  it('is not scanned inside a with <prompt> clause', () => {
    expect(parseHarnessCommand('harness claude with try --no-browser now')).toMatchObject({
      browser: true, prompt: 'try --no-browser now',
    });
  });
});

describe('parseHarnessCommand — --no-mcp', () => {
  it('defaults to true when the flag is absent', () => {
    expect(parseHarnessCommand('harness claude')).toMatchObject({ mcp: true });
  });

  it('turns mcp off with --no-mcp, in any case', () => {
    expect(parseHarnessCommand('harness claude --no-mcp')).toMatchObject({ mcp: false });
    expect(parseHarnessCommand('harness codex --NO-MCP')).toMatchObject({ mcp: false });
  });

  it('lets --no-mcp override a positive form', () => {
    expect(parseHarnessCommand('harness opencode --mcp --no-mcp')).toMatchObject({ mcp: false });
  });

  it('stays on alongside --offline; the effective rule is applied at spawn', () => {
    expect(parseHarnessCommand('harness claude -w --offline')).toMatchObject({ offline: true, mcp: true });
    expect(parseHarnessCommand('harness claude -w --offline --no-mcp')).toMatchObject({ offline: true, mcp: false });
  });

  it('is not scanned inside a with <prompt> clause', () => {
    expect(parseHarnessCommand('harness claude with try --no-mcp now')).toMatchObject({
      mcp: true, prompt: 'try --no-mcp now',
    });
  });
});

describe('parseHarnessCommand — --no-memory', () => {
  it('defaults to true when the flag is absent', () => {
    expect(parseHarnessCommand('harness claude')).toMatchObject({ memory: true });
  });

  it('turns memory off with --no-memory, in any case, without touching mcp', () => {
    expect(parseHarnessCommand('harness claude --no-memory')).toMatchObject({ memory: false, mcp: true });
    expect(parseHarnessCommand('harness codex --NO-MEMORY')).toMatchObject({ memory: false, mcp: true });
    expect(parseHarnessCommand('harness claude --no-mcp')).toMatchObject({ memory: true, mcp: false });
  });

  it('is not scanned inside a with <prompt> clause', () => {
    expect(parseHarnessCommand('harness claude with try --no-memory now')).toMatchObject({
      memory: true, prompt: 'try --no-memory now',
    });
  });
});

describe('parseHarnessCommand — on <address> clause', () => {
  it('parses the address into its destination, bare host, and path', () => {
    expect(parseHarnessCommand('harness claude on admin@devbox:/srv/proj')).toMatchObject({
      remote: { address: 'admin@devbox:/srv/proj', destination: 'admin@devbox', host: 'devbox', path: '/srv/proj' },
    });
  });

  // The remote server's only job is to provision a clone from its project root, so a remote launch
  // without a workspace has no meaning — the clause turns it on rather than erroring.
  it('forces workspace true without -w', () => {
    expect(parseHarnessCommand('harness claude on devbox')).toMatchObject({ workspace: true });
  });

  it('accepts -w alongside it, meaning the same thing', () => {
    expect(parseHarnessCommand('harness claude -w on devbox')).toMatchObject({ workspace: true });
  });

  it('is case-insensitive on the clause keyword', () => {
    expect(parseHarnessCommand('harness claude ON devbox')).toMatchObject({ remote: { host: 'devbox' } });
  });

  it('parses from any position among the other flags', () => {
    expect(parseHarnessCommand('harness codex on devbox --effort low as bot -y --model gpt-5')).toMatchObject({
      name: 'codex', autoApprove: true, model: 'gpt-5', effort: 'low', label: 'bot',
      workspace: true, remote: { host: 'devbox' },
    });
  });

  it('parses the same options in any other order', () => {
    expect(parseHarnessCommand('harness codex --model gpt-5 as bot --effort low on admin@devbox -y')).toMatchObject({
      name: 'codex', autoApprove: true, model: 'gpt-5', effort: 'low', label: 'bot',
      remote: { destination: 'admin@devbox' },
    });
  });

  it('leaves remote unset when there is no clause', () => {
    expect(parseHarnessCommand('harness claude -w')).toMatchObject({ remote: undefined });
  });

  it('errors when on has no following address', () => {
    expect(parseHarnessCommand('harness claude on')).toEqual({ error: expect.stringContaining('Usage: on') });
  });

  it('errors on an address carrying a shell metacharacter', () => {
    expect(parseHarnessCommand('harness claude on devbox;id')).toEqual({
      error: expect.stringContaining('devbox;id'),
    });
  });

  // `splitWithClause` peels the prompt off before any option scanning, so an `on` inside prompt text
  // is never read as a clause.
  it('leaves an on inside a with <prompt> clause as prompt text', () => {
    expect(parseHarnessCommand('harness claude with turn it on devbox')).toEqual({
      name: 'claude', workspace: true, offline: false, autoApprove: true, browser: true, autoResume: false, mcp: true, memory: true,
      prompt: 'turn it on devbox',
    });
  });

  it('parses a real clause to the left of a prompt containing the word on', () => {
    expect(parseHarnessCommand('harness claude on devbox with switch it on')).toMatchObject({
      workspace: true, remote: { host: 'devbox' }, prompt: 'switch it on',
    });
  });

  it.each(['with', 'build-with-ssh'])('reads a saved operand containing with as the address, not a prompt (%s)', (name) => {
    expect(parseHarnessCommand(`harness claude on ${name}`)).toMatchObject({
      workspace: true, remote: { address: name }, prompt: undefined,
    });
    expect(parseHarnessCommand(`harness claude on ${name} with fix the tests`)).toMatchObject({
      remote: { address: name }, prompt: 'fix the tests',
    });
  });

  it('reads a saved operand named as or --offline as the address, not a label or a flag', () => {
    const namedAs = parseHarnessCommand('harness claude on as --model opus');
    expect(namedAs).toMatchObject({ remote: { address: 'as' }, model: 'opus' });
    expect(namedAs).not.toHaveProperty('label');

    const offline = parseHarnessCommand('harness claude on --offline');
    expect(offline).toMatchObject({ remote: { address: '--offline' }, offline: false });
    expect(offline).not.toHaveProperty('label');
  });

  it('reads a saved operand named in as the address, not a group clause', () => {
    const parsed = parseHarnessCommand('harness claude on in group review as bot');
    expect(parsed).toMatchObject({ remote: { address: 'in' }, label: 'bot' });
    expect(parsed).not.toHaveProperty('group');
  });

  it('parses a genuine trailing prompt after a saved operand', () => {
    expect(parseHarnessCommand('harness claude on lab with fix the tests')).toMatchObject({
      remote: { address: 'lab' }, prompt: 'fix the tests',
    });
  });

  it('keeps an on inside a genuine prompt as prompt text', () => {
    expect(parseHarnessCommand('harness claude on lab with turn it on')).toMatchObject({
      remote: { address: 'lab' }, prompt: 'turn it on',
    });
  });
});

describe('parseHarnessCommand — with <prompt> clause', () => {
  it('captures the prompt and keeps it out of option parsing', () => {
    expect(parseHarnessCommand('harness claude with fix the -w flag')).toEqual({
      name: 'claude',
      workspace: true,
      offline: false,
      autoApprove: true,
      browser: true,
      autoResume: false,
      mcp: true,
      memory: true,
      prompt: 'fix the -w flag',
    });
  });

  it('preserves internal spacing in the prompt verbatim', () => {
    expect(parseHarnessCommand('harness claude with  keep   these   spaces')).toMatchObject({
      prompt: 'keep   these   spaces',
    });
  });

  it('parses options to the left of the clause', () => {
    expect(parseHarnessCommand('harness claude -w as bot with run the tests')).toMatchObject({
      workspace: true,
      label: 'bot',
      prompt: 'run the tests',
    });
  });

  it('does not treat a with-prefixed word as the clause keyword', () => {
    expect(parseHarnessCommand('harness claude as without')).toMatchObject({ label: 'without', prompt: undefined });
  });
});

describe('parseHarnessCommand — capture and transcript subcommands', () => {
  it('parses capture <label>', () => {
    expect(parseHarnessCommand('harness capture reviewer')).toEqual({ capture: true, label: 'reviewer' });
  });

  it('parses transcript <label>', () => {
    expect(parseHarnessCommand('harness transcript reviewer')).toEqual({ transcript: true, label: 'reviewer' });
  });

  it('is case-insensitive on the subcommand keyword', () => {
    expect(parseHarnessCommand('harness CAPTURE bot')).toEqual({ capture: true, label: 'bot' });
  });

  // `play` replaced `harness replay`, so `replay` is an unknown harness name rather than a subcommand —
  // and saying so is what keeps a retired spelling from silently reading as a launch.
  it('reads a retired replay subcommand as an unknown harness', () => {
    expect(parseHarnessCommand('harness replay claude'))
      .toEqual({ error: 'Unknown harness "replay". Choose from: claude, opencode, codex.' });
  });
});

describe('parseHarnessCommand — error paths', () => {
  it('errors on a bare harness command', () => {
    expect(parseHarnessCommand('harness')).toEqual({ error: expect.stringContaining('Usage: harness') });
  });

  it('errors on an unknown harness name', () => {
    expect(parseHarnessCommand('harness bogus')).toEqual({
      error: expect.stringContaining('Unknown harness "bogus"'),
    });
  });

  it('errors when auto-approve is asked of a harness without a gate detector', () => {
    vi.mocked(supportsHarnessAutoApprove).mockReturnValue(false);
    expect(parseHarnessCommand('harness opencode -y')).toEqual({
      error: expect.stringMatching(/^-y\/--yes is only supported for the .+ harnesses\.$/),
    });
  });

  it('errors when --auto-resume is asked of a harness without a limit detector', () => {
    vi.mocked(supportsHarnessAutoResume).mockReturnValue(false);
    expect(parseHarnessCommand('harness claude --auto-resume')).toEqual({
      error: expect.stringMatching(/^--auto-resume is only supported for the .+ harnesses\.$/),
    });
    expect(parseHarnessCommand('harness claude --auto-resume')).toEqual({ error: '--auto-resume is only supported for the opencode and codex harnesses.' });
  });

  it('errors when --model has no value', () => {
    expect(parseHarnessCommand('harness claude --model')).toEqual({
      error: String.raw`Usage: harness \<claude|opencode|codex\> --model \<value\>.`,
    });
  });

  it('errors when --effort has no value', () => {
    expect(parseHarnessCommand('harness claude --effort')).toEqual({
      error: String.raw`Usage: harness \<claude|opencode|codex\> --effort \<value\>.`,
    });
  });

  it('errors when as has no label', () => {
    expect(parseHarnessCommand('harness claude as')).toEqual({
      error: String.raw`Usage: harness \<claude|opencode|codex\> as \<label\>.`,
    });
  });

  it('errors when the group clause has no valid name or ID', () => {
    expect(parseHarnessCommand('harness claude in group')).toEqual({
      error: String.raw`Usage: harness \<claude|opencode|codex\> [options] in group \<name|id\>.`,
    });
    expect(parseHarnessCommand('harness claude in group 0')).toMatchObject({ error: expect.stringContaining('group') });
  });

  it('errors when with has no prompt', () => {
    expect(parseHarnessCommand('harness claude with')).toEqual({
      error: String.raw`Usage: harness \<claude|opencode|codex\> [options] with \<prompt\>.`,
    });
  });

  it('errors when the clause leaves no harness name', () => {
    expect(parseHarnessCommand('harness with do something')).toEqual({
      error: expect.stringContaining('Unknown harness'),
    });
  });

  it('errors when capture has no label', () => {
    expect(parseHarnessCommand('harness capture')).toEqual({ error: String.raw`Usage: harness capture \<name\>.` });
  });

  it('errors when transcript has no label', () => {
    expect(parseHarnessCommand('harness transcript')).toEqual({ error: String.raw`Usage: harness transcript \<name\>.` });
  });

  // A usage error is replied as markdown, and markdown reads a bare `<label>` as raw HTML — kept
  // as an invisible element, with a `<name>` it does not allow dropped outright — so the angle
  // brackets are escaped for the renderer to turn back into visible characters.
  it('escapes the angle brackets of every usage error so a renderer prints its placeholders', () => {
    for (const command of ['harness', 'harness claude as', 'harness capture', 'harness transcript', 'harness claude with', 'harness claude --model']) {
      const parsed = parseHarnessCommand(command);
      const error = 'error' in parsed ? parsed.error : '';
      expect(error).not.toBe('');
      expect(error.replaceAll(String.raw`\<`, '')).not.toContain('<');
    }
  });
});

describe('parseHarnessCommand — --keep-alive flags', () => {
  it('parses both flags in any clause order and either letter case', () => {
    expect(parseHarnessCommand('harness claude --keep-alive 5 --keep-alive-limit 30')).toMatchObject({
      keepAlive: { minutes: 5, limitMinutes: 30 },
    });
    expect(parseHarnessCommand('harness codex --KEEP-ALIVE-LIMIT 30 --model gpt-5 --Keep-Alive 5 as bot')).toMatchObject({
      name: 'codex', model: 'gpt-5', label: 'bot', keepAlive: { minutes: 5, limitMinutes: 30 },
    });
    expect(parseHarnessCommand('harness opencode --keep-alive 007')).toMatchObject({
      keepAlive: { minutes: 7 },
    });
  });

  it('leaves keepAlive unset when neither flag is given, and unlimited with no limit', () => {
    expect(parseHarnessCommand('harness claude')).toMatchObject({ keepAlive: undefined });
    expect(parseHarnessCommand('harness claude --keep-alive 5'))
      .toEqual(expect.objectContaining({ keepAlive: { minutes: 5 } }));
  });

  it('accepts a limit equal to the interval', () => {
    expect(parseHarnessCommand('harness claude --keep-alive 5 --keep-alive-limit 5')).toMatchObject({
      keepAlive: { minutes: 5, limitMinutes: 5 },
    });
  });

  it('refuses a bad interval with its sentence, reading values digits-only', () => {
    const refusal = { error: '--keep-alive must be a whole number of minutes, 1 or more.' };
    for (const value of ['0', '-5', '5.0', '5m', '1e2', '+5', '9007199254740992']) {
      expect(parseHarnessCommand(`harness claude --keep-alive ${value}`)).toEqual(refusal);
    }
  });

  it('refuses a bad limit with its sentence, including a bad limit given alone', () => {
    const refusal = { error: '--keep-alive-limit must be a whole number of minutes, 1 or more.' };
    expect(parseHarnessCommand('harness claude --keep-alive 5 --keep-alive-limit 0')).toEqual(refusal);
    expect(parseHarnessCommand('harness claude --keep-alive-limit 0')).toEqual(refusal);
    expect(parseHarnessCommand('harness claude --keep-alive-limit 5m')).toEqual(refusal);
  });

  it('refuses a limit with no interval, and a limit shorter than the interval', () => {
    expect(parseHarnessCommand('harness claude --keep-alive-limit 5')).toEqual({
      error: '--keep-alive-limit requires --keep-alive.',
    });
    expect(parseHarnessCommand('harness claude --keep-alive 10 --keep-alive-limit 5')).toEqual({
      error: '--keep-alive-limit must be at least the --keep-alive interval.',
    });
  });

  it('gets the missing-value usage line naming the flag when a value is absent', () => {
    expect(parseHarnessCommand('harness claude --keep-alive')).toEqual({
      error: String.raw`Usage: harness \<claude|opencode|codex\> --keep-alive \<value\>.`,
    });
    expect(parseHarnessCommand('harness claude --keep-alive 5 --keep-alive-limit')).toEqual({
      error: String.raw`Usage: harness \<claude|opencode|codex\> --keep-alive-limit \<value\>.`,
    });
    expect(parseHarnessCommand('harness claude --keep-alive-limit')).toEqual({
      error: String.raw`Usage: harness \<claude|opencode|codex\> --keep-alive-limit \<value\>.`,
    });
  });

  it('refuses a flag-like value as a bad interval, not as a missing value', () => {
    expect(parseHarnessCommand('harness claude --keep-alive --offline')).toEqual({
      error: '--keep-alive must be a whole number of minutes, 1 or more.',
    });
  });

  it('keeps the first value when a flag is repeated', () => {
    expect(parseHarnessCommand('harness claude --keep-alive 5 --keep-alive 9 --keep-alive-limit 30 --keep-alive-limit 60'))
      .toMatchObject({ keepAlive: { minutes: 5, limitMinutes: 30 } });
  });

  it('is not scanned inside a with <prompt> clause', () => {
    expect(parseHarnessCommand('harness claude with try --keep-alive 5 now')).toMatchObject({
      keepAlive: undefined, prompt: 'try --keep-alive 5 now',
    });
    expect(parseHarnessCommand('harness claude --keep-alive 5 with try --keep-alive 9 now')).toMatchObject({
      keepAlive: { minutes: 5 }, prompt: 'try --keep-alive 9 now',
    });
  });

  it('refuses a role launch for a bad value before any attempt opens, with the same sentences', () => {
    expect(parseHarnessCommand('harness --role planning --keep-alive 0')).toEqual({
      error: '--keep-alive must be a whole number of minutes, 1 or more.',
    });
    expect(parseHarnessCommand('harness --role planning --keep-alive-limit 0')).toEqual({
      error: '--keep-alive-limit must be a whole number of minutes, 1 or more.',
    });
    expect(parseHarnessCommand('harness --role planning --keep-alive-limit 5')).toEqual({
      error: '--keep-alive-limit requires --keep-alive.',
    });
    expect(parseHarnessCommand('harness --role planning --keep-alive 10 --keep-alive-limit 5')).toEqual({
      error: '--keep-alive-limit must be at least the --keep-alive interval.',
    });
    expect(parseHarnessCommand('harness --role planning --keep-alive 5 --keep-alive-limit 30')).toMatchObject({
      role: 'planning',
      tokens: ['--keep-alive', '5', '--keep-alive-limit', '30'],
    });
  });

  it('gets the keep-alive usage line, not the role line, for a missing role-form value', () => {
    expect(parseHarnessCommand('harness --role planning --keep-alive')).toEqual({
      error: String.raw`Usage: harness \<claude|opencode|codex\> --keep-alive \<value\>.`,
    });
    expect(parseHarnessCommand('harness --role planning --keep-alive 5 --keep-alive-limit')).toEqual({
      error: String.raw`Usage: harness \<claude|opencode|codex\> --keep-alive-limit \<value\>.`,
    });
  });

  it('keeps the existing role errors ahead of a keep-alive refusal', () => {
    const roleUsage = String.raw`Usage: harness --role \<name\> [options].`;
    expect(parseHarnessCommand('harness claude --role planning --keep-alive 0')).toEqual({ error: roleUsage });
    expect(parseHarnessCommand('harness --role planning codex --keep-alive 0')).toEqual({ error: roleUsage });
    expect(parseHarnessCommand('harness --role planning --model gpt --keep-alive 0')).toEqual({ error: roleUsage });
    expect(parseHarnessCommand('harness --role planning --keep-alive as')).toEqual({ error: roleUsage });
  });
});

describe('parseHarnessCommand — --role form', () => {
  const roleUsage = String.raw`Usage: harness --role \<name\> [options].`;

  it('parses the bare form with the remote key always present', () => {
    expect(parseHarnessCommand('harness --role planning')).toEqual({
      role: 'planning', tokens: [], remote: undefined, prompt: undefined,
    });
    expect(parseHarnessCommand('harness --role planning')).toHaveProperty('remote');
  });

  it('combines with the existing clauses in any order before with', () => {
    expect(parseHarnessCommand('harness --role planning -y -b --no-mcp --no-memory --auto-resume --no-workspace'))
      .toMatchObject({ role: 'planning', tokens: ['-y', '-b', '--no-mcp', '--no-memory', '--auto-resume', '--no-workspace'] });
    expect(parseHarnessCommand('harness -y --role planning as bot'))
      .toMatchObject({ role: 'planning', tokens: ['-y', 'as', 'bot'] });
    expect(parseHarnessCommand('harness --role planning in group Review -w'))
      .toMatchObject({ role: 'planning', tokens: ['-w'], group: 'Review' });
    expect(parseHarnessCommand('harness --ROLE planning'))
      .toMatchObject({ role: 'planning', tokens: [] });
  });

  it('parses the on clause in any position, blanking its operand in the tokens', () => {
    expect(parseHarnessCommand('harness --role planning on devbox -y')).toMatchObject({
      role: 'planning', tokens: ['on', '', '-y'], remote: { address: 'devbox', host: 'devbox' },
    });
    expect(parseHarnessCommand('harness on devbox --role planning')).toMatchObject({
      role: 'planning', tokens: ['on', ''], remote: { address: 'devbox', host: 'devbox' },
    });
  });

  it('keeps a with prompt out of flag scanning', () => {
    expect(parseHarnessCommand('harness --role planning -y with fix --model now')).toMatchObject({
      role: 'planning', tokens: ['-y'], prompt: 'fix --model now',
    });
  });

  it('does not treat a role or label named like a harness as a conflict', () => {
    expect(parseHarnessCommand('harness --role claude')).toMatchObject({ role: 'claude', tokens: [] });
    expect(parseHarnessCommand('harness --role planning as codex'))
      .toMatchObject({ role: 'planning', tokens: ['as', 'codex'] });
    expect(parseHarnessCommand('harness --role planning on claude')).toMatchObject({
      role: 'planning', remote: { address: 'claude' },
    });
  });

  it('errors with the one role usage line for a harness name beside --role', () => {
    expect(parseHarnessCommand('harness claude --role planning')).toEqual({ error: roleUsage });
    expect(parseHarnessCommand('harness --role planning codex')).toEqual({ error: roleUsage });
  });

  it('errors with the one role usage line for --model or --effort beside --role', () => {
    expect(parseHarnessCommand('harness --role planning --model gpt')).toEqual({ error: roleUsage });
    expect(parseHarnessCommand('harness --role planning --effort high')).toEqual({ error: roleUsage });
  });

  it('errors with the one role usage line when --role has no name', () => {
    expect(parseHarnessCommand('harness --role')).toEqual({ error: roleUsage });
  });

  it('errors with the one role usage line when as has no label', () => {
    expect(parseHarnessCommand('harness --role planning as')).toEqual({ error: roleUsage });
    expect(parseHarnessCommand('harness --role planning -y as')).toEqual({ error: roleUsage });
  });

  it('errors with the one role usage line when as is followed only by the blanked saved-host operand', () => {
    // The group clause takes `on` as its group name, so removing it leaves `as` before the token
    // blanked where the saved-host operand stood — no label token remains.
    expect(parseHarnessCommand('harness --role planning as in group on devbox')).toEqual({ error: roleUsage });
  });

  it('still reads a saved host named --role as the on address', () => {
    expect(parseHarnessCommand('harness claude on --role')).toMatchObject({
      name: 'claude', remote: { address: '--role' },
    });
    expect(parseHarnessCommand('harness --role planning on --role')).toMatchObject({
      role: 'planning', tokens: ['on', ''], remote: { address: '--role' },
    });
  });
});
