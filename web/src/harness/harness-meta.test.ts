import { describe, it, expect } from 'vitest';
import { flagLabel, hasWorkspace, modelLastSegment, workspaceFromDisplay } from './harness-meta';

describe('workspaceFromDisplay', () => {
  it('names the workspace and leaves nothing to show at its root', () => {
    expect(workspaceFromDisplay('$workspace/opencode')).toEqual({ name: 'opencode', remainder: '' });
  });

  it('separates the workspace name from the whole path below it', () => {
    expect(workspaceFromDisplay('$workspace/opencode/src/nested')).toEqual({ name: 'opencode', remainder: 'src/nested' });
  });

  it.each([
    ['the bare symbol', '$workspace'],
    ['the symbol with no name after its slash', '$workspace/'],
    ['the symbol with an empty name before a path', '$workspace//src'],
    ['a longer name that starts like the symbol', '$workspaces/opencode'],
    ['a path under the project root', '$root/src'],
    ['no display path', undefined],
  ])('names no workspace for %s', (_case, cwdDisplay) => {
    expect(workspaceFromDisplay(cwdDisplay)).toBeUndefined();
  });
});

describe('modelLastSegment', () => {
  it('keeps only what follows the last slash', () => {
    expect(modelLastSegment('openrouter/anthropic/claude-opus')).toBe('claude-opus');
  });

  it('keeps a model with no slash whole', () => {
    expect(modelLastSegment('opus')).toBe('opus');
  });
});

describe('hasWorkspace', () => {
  it.each([
    ['a landed workspace', ['autoApprove', 'workspaced']],
    ['a workspace still provisioning', ['autoApprove', 'provisioning']],
  ])('is true for %s', (_case, flags) => {
    expect(hasWorkspace(flags)).toBe(true);
  });

  it.each([
    ['other flags alone', ['autoApprove', 'mcp']],
    ['an empty list', []],
    ['no list', undefined],
  ])('is false for %s', (_case, flags) => {
    expect(hasWorkspace(flags)).toBe(false);
  });
});

describe('flagLabel', () => {
  const workspace = { name: 'opencode', remainder: 'src' };
  const keepAlive = { setting: { minutes: 50, limitMinutes: 240 }, state: 'paused' } as const;

  it('names the workspace on the workspaced flag', () => {
    expect(flagLabel('workspaced', 'Workspaced', workspace, undefined)).toBe('Workspace: opencode');
  });

  it('keeps the default label on the workspaced flag when no workspace is named', () => {
    expect(flagLabel('workspaced', 'Workspaced', undefined, keepAlive)).toBe('Workspaced');
  });

  it.each(['keepAlive', 'keepAliveActive'])('composes the keep-alive text on the %s flag', (flag) => {
    expect(flagLabel(flag, 'Keep-alive', workspace, keepAlive)).toBe('Keep-alive (paused): every 50 min, limit 240 min');
  });

  it('keeps the default label on a keep-alive flag with no keep-alive value', () => {
    expect(flagLabel('keepAlive', 'Keep-alive', workspace, undefined)).toBe('Keep-alive');
  });

  it('keeps the default label on any other flag', () => {
    expect(flagLabel('provisioning', 'Provisioning workspace', workspace, keepAlive)).toBe('Provisioning workspace');
  });
});
