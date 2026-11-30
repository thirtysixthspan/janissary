import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadProjectTokens } from '../../project/tokens.js';
import { fetchOpenCodeModels, parseOpenCodeModels } from './opencode.js';
import { PROVIDER_TIMEOUT_MS, type ProviderCommand } from './result.js';

function tokenDir(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'opencode-env-'));
  mkdirSync(path.join(dir, '.janissary'));
  for (const [file, value] of Object.entries(files)) writeFileSync(path.join(dir, '.janissary', file), value);
  return dir;
}

async function commandEnvironment(files: Record<string, string>): Promise<NodeJS.ProcessEnv> {
  loadProjectTokens(tokenDir(files), tokenDir({}));
  const command = vi.fn<ProviderCommand>().mockResolvedValue('');
  await fetchOpenCodeModels(new AbortController().signal, command);
  return command.mock.calls[0]?.[2].env ?? {};
}

describe('parseOpenCodeModels', () => {
  it('keeps trimmed bare and prefixed ids and ignores blank lines', () => {
    expect(parseOpenCodeModels('  gpt-6-sol  \n\nopenai/gpt-6-astra\nopencode/model\n')).toEqual([
      { id: 'gpt-6-sol' },
      { id: 'openai/gpt-6-astra' },
      { id: 'opencode/model' },
    ]);
  });

  it.each(['/model', 'provider/', 'duplicate\nduplicate'])('rejects invalid ids in %j', (output) => {
    expect(() => parseOpenCodeModels(output)).toThrow();
  });
});

describe('fetchOpenCodeModels', () => {
  it('lists models through a standalone instance with a signal and deadline', async () => {
    const signal = new AbortController().signal;
    const command = vi.fn<ProviderCommand>().mockResolvedValue('openai/gpt-6-astra\n');

    await expect(fetchOpenCodeModels(signal, command)).resolves.toEqual({
      status: 'ok', records: [{ id: 'openai/gpt-6-astra' }],
    });
    expect(command).toHaveBeenCalledWith('opencode', ['models', '--standalone'], expect.objectContaining({
      signal, timeout: PROVIDER_TIMEOUT_MS,
    }));
  });

  it('skips a missing CLI and fails other process errors', async () => {
    const missing = Object.assign(new Error('not found'), { code: 'ENOENT' });
    const command: ProviderCommand = async () => { throw missing; };
    await expect(fetchOpenCodeModels(new AbortController().signal, command)).resolves.toEqual({
      status: 'skipped', reason: 'opencode is not installed',
    });

    const failing: ProviderCommand = async () => { throw new Error('process failed\nextra detail'); };
    await expect(fetchOpenCodeModels(new AbortController().signal, failing)).resolves.toEqual({
      status: 'failed', reason: 'process failed',
    });
  });

  it('turns timeouts and invalid command output into full failures', async () => {
    const timedOut: ProviderCommand = async () => {
      throw Object.assign(new Error('timed out'), { code: 'ETIMEDOUT' });
    };
    await expect(fetchOpenCodeModels(new AbortController().signal, timedOut)).resolves.toEqual({
      status: 'failed', reason: 'timed out after 30 s',
    });

    const malformed: ProviderCommand = async () => '/model';
    await expect(fetchOpenCodeModels(new AbortController().signal, malformed)).resolves.toMatchObject({
      status: 'failed', reason: 'invalid model id in opencode output',
    });
  });
});

describe('fetchOpenCodeModels command environment', () => {
  afterEach(() => {
    loadProjectTokens(tokenDir({}), tokenDir({}));
  });

  it('hands a gemini-token to the CLI under both Google variables', async () => {
    const env = await commandEnvironment({ 'gemini-token': 'google-key\n' });

    expect(env.GEMINI_API_KEY).toBe('google-key');
    expect(env.GOOGLE_GENERATIVE_AI_API_KEY).toBe('google-key');
  });

  it('lets a token file override the same variable exported in the Janissary environment', async () => {
    const previous = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'ambient-key';
    try {
      const env = await commandEnvironment({ 'gemini-token': 'file-key' });

      expect(env.GEMINI_API_KEY).toBe('file-key');
    } finally {
      if (previous === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = previous;
    }
  });

  it('hands the OpenCode and Kilo tokens to the CLI under their variables', async () => {
    const env = await commandEnvironment({ 'opencode-token': 'zen-key', 'kilo-token': 'kilo-key' });

    expect(env.OPENCODE_API_KEY).toBe('zen-key');
    expect(env.KILO_API_KEY).toBe('kilo-key');
  });

  it('leaves the GitHub and search keys out of the CLI environment', async () => {
    const env = await commandEnvironment({
      'github-token': 'gh-value',
      'tavily-token': 'tavily-value',
      'tinyfish-token': 'tinyfish-value',
    });

    expect(env.GH_TOKEN).not.toBe('gh-value');
    expect(env.TAVILY_API_KEY).not.toBe('tavily-value');
    expect(env.TINYFISH_API_KEY).not.toBe('tinyfish-value');
  });

  it('keeps the Janissary environment unchanged when no token file is set', async () => {
    const previous = process.env.JANISSARY_TEST_AMBIENT;
    process.env.JANISSARY_TEST_AMBIENT = 'kept';
    try {
      const env = await commandEnvironment({});

      expect(env.JANISSARY_TEST_AMBIENT).toBe('kept');
      expect(env.GEMINI_API_KEY).toBe(process.env.GEMINI_API_KEY);
    } finally {
      if (previous === undefined) delete process.env.JANISSARY_TEST_AMBIENT;
      else process.env.JANISSARY_TEST_AMBIENT = previous;
    }
  });
});
