import { describe, it, expect, vi } from 'vitest';

vi.mock('../project/tokens.js', () => ({
  getProjectTokens: () => ({ github: 'gh-token' }),
}));
vi.mock('../git/identity.js', () => ({
  getGitIdentity: () => ({ name: 'Ada Lovelace', email: 'ada@example.com' }),
}));

import { openingFrame } from './opening-frame.js';

const catalog = { claude: [{ id: 'fixture-model' }] };

describe('openingFrame', () => {
  it('builds a provision carrying the catalog with its tokens, identity, origin and depth', () => {
    expect(openingFrame({
      label: 'agent', depth: 3, origin: { origin: 'https://example.com/repo.git' }, catalog,
    })).toEqual({
      type: 'provision', label: 'agent', tokens: { github: 'gh-token' },
      identity: { name: 'Ada Lovelace', email: 'ada@example.com' },
      origin: 'https://example.com/repo.git', depth: 3, catalog,
    });

    const shallow = openingFrame({ label: 'agent', origin: {}, catalog });
    expect(shallow).toEqual({
      type: 'provision', label: 'agent', tokens: { github: 'gh-token' },
      identity: { name: 'Ada Lovelace', email: 'ada@example.com' }, catalog,
    });
    expect(shallow).not.toHaveProperty('depth');
  });

  it('builds an attach with its restore, origin and terminate flags and no catalog', () => {
    const frame = openingFrame({
      session: 'sess-1', restore: true, terminate: true, label: 'agent',
      origin: { origin: 'https://example.com/repo.git' }, catalog,
    });
    expect(frame).toEqual({
      type: 'attach', session: 'sess-1', restore: true,
      origin: 'https://example.com/repo.git', terminate: true,
    });
    expect(frame).not.toHaveProperty('catalog');
  });
});
