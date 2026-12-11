import { describe, expect, it, vi } from 'vitest';
import { acpLaunchFor, acpLaunchForEntry } from './launch.js';
import { CODEX_DENY_ALL } from './internal-tools-test-fixture.js';

describe('acpLaunchFor', () => {
  it('maps opencode to its ACP command and model configuration', () => {
    expect(acpLaunchFor({ harness: 'opencode', model: 'google/gemini' }))
      .toEqual({
        command: 'opencode',
        args: ['--standalone', 'acp'],
        env: { OPENCODE_CONFIG_CONTENT: JSON.stringify({ model: 'google/gemini' }) },
      });
  });

  it('keeps ambient opencode routing variables out of the launch environment', () => {
    vi.stubEnv('OPENCODE_SESSION_ID', 'parent-session');
    vi.stubEnv('OPENCODE_TERMINAL', 'parent-terminal');
    vi.stubEnv('OPENCODE_PORT', '4096');
    try {
      const launch = acpLaunchFor({ harness: 'opencode', model: 'google/gemini' });

      expect(Object.keys(launch.env)).toEqual(['OPENCODE_CONFIG_CONTENT']);
      expect(launch.env.OPENCODE_CONFIG_CONTENT).toBe(JSON.stringify({ model: 'google/gemini' }));
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('writes an opencode variant into the config model as model#variant', () => {
    expect(acpLaunchFor({ harness: 'opencode', model: 'google/gemini', variant: 'high' }).env)
      .toEqual({ OPENCODE_CONFIG_CONTENT: JSON.stringify({ model: 'google/gemini#high' }) });
  });

  it('keeps claude at the default effort when no variant is named', () => {
    expect(acpLaunchFor({ harness: 'claude', model: 'claude-sonnet' }).env)
      .toEqual({ ANTHROPIC_MODEL: 'claude-sonnet', CLAUDE_THINKING_EFFORT: 'default' });
  });

  it('has no launch for a harness without an ACP adapter', () => {
    expect(acpLaunchFor({ harness: 'codex', model: 'gpt-5' })).toBeUndefined();
  });

  it('maps claude to its ACP adapter and model environment', () => {
    expect(acpLaunchFor({ harness: 'claude', model: 'claude-sonnet', variant: 'high' }))
      .toEqual({
        command: 'npx',
        args: ['@zed-industries/claude-code-acp'],
        env: { ANTHROPIC_MODEL: 'claude-sonnet', CLAUDE_THINKING_EFFORT: 'high' },
      });
  });
});

describe('acpLaunchForEntry', () => {
  it('launches an opencode entry as an opencode persona with its effort as the variant and every permission denied', () => {
    const launch = acpLaunchForEntry({ harness: 'opencode', model: 'opencode-go/deepseek-v4.1-flash', effort: 'medium' });

    expect(launch?.command).toBe('opencode');
    expect(launch?.args).toEqual(['--standalone', 'acp']);
    expect(JSON.parse(launch?.env.OPENCODE_CONFIG_CONTENT ?? ''))
      .toEqual({ model: 'opencode-go/deepseek-v4.1-flash#medium', permission: 'deny' });
  });

  it('launches an opencode entry without an effort on the bare model', () => {
    const launch = acpLaunchForEntry({ harness: 'opencode', model: 'opencode-go/deepseek-v4.1-flash' });

    expect(JSON.parse(launch?.env.OPENCODE_CONFIG_CONTENT ?? ''))
      .toEqual({ model: 'opencode-go/deepseek-v4.1-flash', permission: 'deny' });
  });

  it('launches a claude entry through the bundled adapter with model and effort env values and no built-in tools', () => {
    expect(acpLaunchForEntry({ harness: 'claude', model: 'claude-haiku-4-5', effort: 'high' })).toEqual({
      command: 'claude-agent-acp',
      args: [],
      env: { ANTHROPIC_MODEL: 'claude-haiku-4-5', CLAUDE_THINKING_EFFORT: 'high' },
      sessionMeta: { claudeCode: { options: { tools: [] } } },
    });
  });

  it('launches a codex entry through the bundled adapter with its config in CODEX_CONFIG', () => {
    const launch = acpLaunchForEntry({ harness: 'codex', model: 'gpt-6-luna', effort: 'high' });

    expect(launch?.command).toBe('codex-acp');
    expect(launch?.args).toEqual([]);
    expect(launch?.env.INITIAL_AGENT_MODE).toBe('read-only');
    expect(JSON.parse(launch?.env.CODEX_CONFIG ?? ''))
      .toEqual({ model: 'gpt-6-luna', model_reasoning_effort: 'high', ...CODEX_DENY_ALL });
  });

  it('leaves codex’s effort alone when the entry sets none', () => {
    const launch = acpLaunchForEntry({ harness: 'codex', model: 'gpt-6-luna' });

    expect(launch?.args).toEqual([]);
    expect(launch?.env.INITIAL_AGENT_MODE).toBe('read-only');
    expect(JSON.parse(launch?.env.CODEX_CONFIG ?? '')).toEqual({ model: 'gpt-6-luna', ...CODEX_DENY_ALL });
  });

  it('has no launch for a harness without an ACP adapter', () => {
    expect(acpLaunchForEntry({ harness: 'gemini', model: 'gemini-3' })).toBeUndefined();
  });
});
