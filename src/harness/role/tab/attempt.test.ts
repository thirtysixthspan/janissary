import { describe, it, expect, vi, afterEach } from 'vitest';
import { supportsHarnessAutoApprove } from '../../auto/approve.js';
import { supportsHarnessAutoResume } from '../../auto/resume.js';
import type * as AutoApprove from '../../auto/approve.js';
import type * as AutoResume from '../../auto/resume.js';
import { parseHarnessCommand, type HarnessParsed, type HarnessRoleLaunch } from '../../command-parse.js';
import type { RemoteAddress } from '../../../remote/address.js';
import {
  buildRoleAttemptLaunch,
  rolePreferenceRefusal,
  roleSignalForCapture,
  withoutUnsupportedPreferences,
} from './attempt.js';

// Every bundled harness has both detectors, so an unsupported harness is reachable only by
// stubbing the support predicates, as the parser tests already do.
vi.mock('../../auto/approve.js', async (importOriginal) => {
  const actual = await importOriginal<typeof AutoApprove>();
  return { ...actual, supportsHarnessAutoApprove: vi.fn(actual.supportsHarnessAutoApprove) };
});

vi.mock('../../auto/resume.js', async (importOriginal) => {
  const actual = await importOriginal<typeof AutoResume>();
  return { ...actual, supportsHarnessAutoResume: vi.fn(actual.supportsHarnessAutoResume) };
});

afterEach(() => {
  vi.mocked(supportsHarnessAutoApprove).mockReset();
  vi.mocked(supportsHarnessAutoResume).mockReset();
});

const variant = (overrides: Partial<HarnessRoleLaunch> = {}): HarnessRoleLaunch => ({
  role: 'planning', tokens: [], remote: undefined, ...overrides,
});
const roleLaunchOf = (parsed: HarnessParsed): HarnessRoleLaunch => {
  if (!('tokens' in parsed)) throw new Error('expected a role launch carrying tokens');
  return parsed;
};
const remote: RemoteAddress = { address: 'devbox', destination: 'devbox', host: 'devbox' };

const SIGN_IN = 'Welcome to Codex\n> 1. Sign in with ChatGPT\nPress enter to continue';
const CODEX_LIMIT = '■ You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit https://chatgpt.com/codex/settings/usage to purchase more credits or try again at 1:20 PM.';
const OPENCODE_LIMIT = 'Usage limit reached. It will reset in 1 hour.';
const CLAUDE_LIMIT = 'Claude usage limit reached. Your limit will reset at 1:20 PM.';
const CLAUDE_NATIVE_WAIT = 'Claude usage limit reached. Your limit will reset at 1:20 PM.\nWaiting for the limit to reset…';
const CLAUDE_APPROACHING = 'Approaching usage limit · resets at 9pm\n❯ ';

describe('withoutUnsupportedPreferences', () => {
  it('drops -y/--yes and --auto-resume for a harness supporting neither', () => {
    vi.mocked(supportsHarnessAutoApprove).mockReturnValue(false);
    vi.mocked(supportsHarnessAutoResume).mockReturnValue(false);
    expect(withoutUnsupportedPreferences(['-y', '--yes', '--auto-resume', '-w'], 'claude')).toEqual(['-w']);
  });

  it('drops --auto-resume case-insensitively, as the parser counts it', () => {
    vi.mocked(supportsHarnessAutoResume).mockReturnValue(false);
    expect(withoutUnsupportedPreferences(['--AUTO-RESUME'], 'claude')).toEqual([]);
  });

  it('drops nothing under an opt-out, where the request is suppressed', () => {
    vi.mocked(supportsHarnessAutoApprove).mockReturnValue(false);
    vi.mocked(supportsHarnessAutoResume).mockReturnValue(false);
    const tokens = ['-y', '--no-auto-approve', '--auto-resume', '--no-auto-resume'];
    expect(withoutUnsupportedPreferences(tokens, 'claude')).toEqual(tokens);
  });

  it('keeps case-variant -y spellings the parser does not count as requests', () => {
    vi.mocked(supportsHarnessAutoApprove).mockReturnValue(false);
    expect(withoutUnsupportedPreferences(['-Y', '--YES'], 'claude')).toEqual(['-Y', '--YES']);
  });

  it('never drops the label after as', () => {
    vi.mocked(supportsHarnessAutoApprove).mockReturnValue(false);
    vi.mocked(supportsHarnessAutoResume).mockReturnValue(false);
    expect(withoutUnsupportedPreferences(['as', '-y', '--auto-resume', '-y'], 'claude')).toEqual(['as', '-y']);
  });

  it('keeps both preferences for a harness supporting them', () => {
    expect(withoutUnsupportedPreferences(['-y', '--auto-resume'], 'codex')).toEqual(['-y', '--auto-resume']);
  });
});

describe('rolePreferenceRefusal', () => {
  it('refuses --auto-resume when no enabled entry supports it', () => {
    expect(rolePreferenceRefusal(['--auto-resume'], [{ harness: 'claude' }]))
      .toBe('--auto-resume is only supported for the opencode and codex harnesses.');
  });

  it('refuses -y when no enabled entry supports it', () => {
    vi.mocked(supportsHarnessAutoApprove).mockReturnValue(false);
    expect(rolePreferenceRefusal(['-y'], [{ harness: 'claude' }]))
      .toBe('-y/--yes is only supported for the claude, opencode, and codex harnesses.');
  });

  it('passes when any enabled entry supports the requested flag', () => {
    expect(rolePreferenceRefusal(['--auto-resume'], [{ harness: 'claude' }, { harness: 'codex' }])).toBeUndefined();
    expect(rolePreferenceRefusal(['-y'], [{ harness: 'claude' }])).toBeUndefined();
  });

  it('passes both opt-outs unchecked', () => {
    vi.mocked(supportsHarnessAutoApprove).mockReturnValue(false);
    expect(rolePreferenceRefusal(['--auto-resume', '--no-auto-resume'], [{ harness: 'claude' }])).toBeUndefined();
    expect(rolePreferenceRefusal(['-y', '--no-auto-approve'], [{ harness: 'claude' }])).toBeUndefined();
  });

  it('does not count case-variant -y spellings or the as label as requests', () => {
    vi.mocked(supportsHarnessAutoApprove).mockReturnValue(false);
    expect(rolePreferenceRefusal(['-Y'], [{ harness: 'claude' }])).toBeUndefined();
    expect(rolePreferenceRefusal(['as', '--auto-resume'], [{ harness: 'claude' }])).toBeUndefined();
  });
});

describe('buildRoleAttemptLaunch', () => {
  it('carries per-harness defaults, the entry model and effort, and the group — with no prompt field', () => {
    const launch = buildRoleAttemptLaunch(
      variant({ prompt: 'do it', group: 'Review' }),
      { harness: 'claude', model: 'opus', effort: 'high' },
      undefined, 'planning',
    );
    expect(launch).toEqual({
      name: 'claude', workspace: true, offline: false, autoApprove: true, browser: true,
      autoResume: false, mcp: true, memory: true, model: 'opus', effort: 'high', role: 'planning', group: 'Review',
    });
    expect(launch).not.toHaveProperty('prompt');
  });

  it('defaults auto-resume on for codex and opencode, off for claude', () => {
    expect(buildRoleAttemptLaunch(variant(), { harness: 'codex', model: 'gpt' }, undefined, 'planning'))
      .toMatchObject({ autoResume: true });
    expect(buildRoleAttemptLaunch(variant(), { harness: 'opencode', model: 'glm' }, undefined, 'planning'))
      .toMatchObject({ autoResume: true });
    expect(buildRoleAttemptLaunch(variant(), { harness: 'claude', model: 'opus' }, undefined, 'planning'))
      .toMatchObject({ autoResume: false });
  });

  it('forces the workspace under a remote address', () => {
    expect(buildRoleAttemptLaunch(variant({ tokens: ['--no-workspace'] }), { harness: 'claude', model: 'opus' }, remote, 'planning'))
      .toMatchObject({ workspace: true, remote });
  });

  it('drops an unsupported requested preference instead of erroring, as a walk preference', () => {
    vi.mocked(supportsHarnessAutoApprove).mockReturnValue(false);
    vi.mocked(supportsHarnessAutoResume).mockReturnValue(false);
    expect(buildRoleAttemptLaunch(variant({ tokens: ['-y', '--auto-resume'] }), { harness: 'claude', model: 'opus' }, undefined, 'planning'))
      .toMatchObject({ autoApprove: false, autoResume: false });
  });

  it('carries the keep-alive setting from its tokens, alongside the entry model, effort, and group', () => {
    const launch = buildRoleAttemptLaunch(
      variant({ tokens: ['--keep-alive', '5', '--keep-alive-limit', '30'], prompt: 'do it', group: 'Review' }),
      { harness: 'claude', model: 'opus', effort: 'high' },
      undefined, 'planning',
    );
    expect(launch).toMatchObject({
      keepAlive: { minutes: 5, limitMinutes: 30 }, model: 'opus', effort: 'high', role: 'planning', group: 'Review',
    });
    expect(launch).not.toHaveProperty('prompt');

    expect(buildRoleAttemptLaunch(
      variant({ tokens: ['--keep-alive', '5'] }),
      { harness: 'codex', model: 'gpt' },
      undefined, 'planning',
    )).toMatchObject({ keepAlive: { minutes: 5 } });
  });

  it('carries the keep-alive setting from a typed role command through to its attempt launch', () => {
    const parsed = parseHarnessCommand('harness --role planning --keep-alive 5 --keep-alive-limit 30');
    expect(parsed).toMatchObject({
      role: 'planning',
      tokens: ['--keep-alive', '5', '--keep-alive-limit', '30'],
    });
    const roleLaunch = roleLaunchOf(parsed);
    expect(buildRoleAttemptLaunch(
      roleLaunch,
      { harness: 'claude', model: 'opus' },
      undefined, roleLaunch.role,
    )).toMatchObject({ keepAlive: { minutes: 5, limitMinutes: 30 }, model: 'opus', role: 'planning' });
  });

  it('carries an opencode entry effort beside its model', () => {
    expect(buildRoleAttemptLaunch(variant(), { harness: 'opencode', model: 'glm', effort: 'high' }, undefined, 'planning'))
      .toMatchObject({ name: 'opencode', model: 'glm', effort: 'high' });
  });
});

describe('roleSignalForCapture', () => {
  it('answers the sign-in kind carrying the verified constant for the Codex menu', () => {
    expect(roleSignalForCapture('codex', SIGN_IN)).toEqual({
      kind: 'sign-in', error: 'Codex requires sign-in on the host running this harness.',
    });
  });

  it('answers the usage-limit kind carrying the settled literal for each harness limit fixture', () => {
    const limit = { kind: 'usage-limit', error: 'Usage limit reached.' };
    expect(roleSignalForCapture('codex', CODEX_LIMIT)).toEqual(limit);
    expect(roleSignalForCapture('opencode', OPENCODE_LIMIT)).toEqual(limit);
    expect(roleSignalForCapture('claude', CLAUDE_LIMIT)).toEqual(limit);
    expect(roleSignalForCapture('claude', CLAUDE_NATIVE_WAIT)).toEqual(limit);
  });

  it('answers no signal for Claude’s approaching-limit warning or a benign screen', () => {
    expect(roleSignalForCapture('claude', CLAUDE_APPROACHING)).toBeUndefined();
    for (const harness of ['claude', 'codex', 'opencode']) {
      expect(roleSignalForCapture(harness, 'an ordinary composer')).toBeUndefined();
    }
  });
});
