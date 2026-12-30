import { describe, expect, it, vi } from 'vitest';
import { openConnectionRow } from './open-connection-row';

describe('openConnectionRow', () => {
  it('opens a record row and this tab\'s tab-scoped ACP row through the record RPC', () => {
    const send = vi.fn();

    openConnectionRow({ send }, 'agent2', { text: 'Agent: task.md', kind: 'acp', recordId: 'record-1' });
    openConnectionRow({ send }, 'agent2', {
      text: 'acp:tell:opencode', kind: 'acp', acpRef: { scope: 'tab', label: 'agent2', role: 'tell' },
    });

    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenNthCalledWith(1, {
      method: 'openConnectionRecord', params: { tab: 'agent2', recordId: 'record-1' },
    });
    expect(send).toHaveBeenNthCalledWith(2, {
      method: 'openConnectionRecord', params: { tab: 'agent2', acpRef: { scope: 'tab', label: 'agent2', role: 'tell' } },
    });
  });

  it('opens only the durable record when both targets are present', () => {
    const send = vi.fn();

    openConnectionRow({ send }, 'agent2', {
      text: 'acp:tell:opencode',
      kind: 'acp',
      recordId: 'record-1',
      acpRef: { scope: 'tab', label: 'agent2', role: 'tell' },
    });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      method: 'openConnectionRecord', params: { tab: 'agent2', recordId: 'record-1' },
    });
  });

  it.each([
    ['monitor', { scope: 'monitor' as const, name: 'watch' }],
    ['another tab', { scope: 'tab' as const, label: 'other', role: 'ask' as const }],
  ])('leaves a %s row snapshot-only', (_case, acpRef) => {
    const send = vi.fn();

    openConnectionRow({ send }, 'agent2', { text: 'row', kind: 'acp', acpRef });

    expect(send).not.toHaveBeenCalled();
  });

  it('sends nothing for a row without a record or ACP reference', () => {
    const send = vi.fn();

    openConnectionRow({ send }, 'agent2', { text: 'ssh:devbox', kind: 'ssh' });

    expect(send).not.toHaveBeenCalled();
  });
});
