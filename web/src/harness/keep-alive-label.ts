import type { HarnessView } from '@shared/protocol';

type KeepAliveField = NonNullable<HarnessView['keepAlive']>;

// The keep-alive flag's tooltip from the harness view's keep-alive field: the reason follows the
// name in each plain state, and the launch's own minutes — and limit, when it has one — always
// follow it.
export function keepAliveLabel(keepAlive: KeepAliveField): string {
  const { setting, state } = keepAlive;
  const limit = setting.limitMinutes === undefined ? '' : `, limit ${setting.limitMinutes} min`;
  const heads: Record<KeepAliveField['state'], string> = {
    active: 'Keep-alive',
    waiting: 'Keep-alive (waiting for first turn)',
    paused: 'Keep-alive (paused)',
    ended: 'Keep-alive (limit reached)',
  };
  return `${heads[state]}: every ${setting.minutes} min${limit}`;
}
