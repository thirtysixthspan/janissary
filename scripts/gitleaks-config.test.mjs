import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const config = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.gitleaks.toml'), 'utf8');

describe('gitleaks config', () => {
  it('extends the default rules', () => {
    expect(config).toContain('[extend]');
    expect(config).toContain('useDefault = true');
  });

  it('allowlists the supplied test key as a stopword', () => {
    const allowlist = config.slice(config.indexOf('[allowlist]'));

    expect(allowlist).toContain('stopwords');
    expect(allowlist).toContain('sk-live-abcdef1234567890');
  });
});
