import type { ConnectionView } from '@shared/protocol';
import type { JanusClient } from '../ws/ws';

// A popup row opens its connection tab through the connections command, with this tab as the
// owner. Only a durable record id or a tab-scoped ACP reference has a record tab to open; monitor
// and editor rows stay snapshot-only.
export function openConnectionRow(client: Pick<JanusClient, 'send'>, label: string, row: ConnectionView): void {
  if (row.recordId !== undefined) {
    client.send({ method: 'openConnectionRecord', params: { tab: label, recordId: row.recordId } });
    return;
  }
  if (row.acpRef?.scope !== 'tab' || row.acpRef.label !== label) return;
  client.send({ method: 'openConnectionRecord', params: { tab: label, acpRef: row.acpRef } });
}
