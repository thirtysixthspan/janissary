import type { IMarker, Terminal } from '@xterm/xterm';
import type { TabPluginClientCapabilities } from '../api';
import type { ShellAcpReceipt, ShellConnectionRow } from '@shared/plugins/shell/shared';
import { addThinkingMarker, type ThinkingMarkerHandle, type ThinkingMarkerView } from './thinking-marker-decoration';

type BackgroundReceiver = Parameters<NonNullable<TabPluginClientCapabilities['onBackgroundReply']>>[0];
type BackgroundReply = Parameters<BackgroundReceiver>[0];
type ReplyRecord = NonNullable<BackgroundReply['record']>;

type Settlement =
  | { kind: 'pending' }
  | { kind: 'link'; record: ReplyRecord }
  | { kind: 'none' };

type RecordReceipt = Extract<ShellAcpReceipt, { kind: 'record' }>;

type Entry = {
  recordId: string;
  name: string;
  handle: ThinkingMarkerHandle | undefined;
  settlement: Settlement;
};

export type ReplyMarkers = { entries: Map<string, Entry>; roleEchoes: Set<string> };

export function createReplyMarkers(): ReplyMarkers {
  return { entries: new Map(), roleEchoes: new Set() };
}

type OpenConnection = React.RefObject<((row: ShellConnectionRow) => void) | undefined>;

type Draw = (marker: IMarker) => void;

function runningView(entry: Entry, openConnection: OpenConnection): ThinkingMarkerView {
  return {
    kind: 'running',
    name: entry.name,
    onOpen: () => {
      openConnection.current?.({ text: entry.name, kind: 'acp', recordId: entry.recordId });
    },
  };
}

function linkView(record: ReplyRecord, openConnection: OpenConnection): ThinkingMarkerView {
  return {
    kind: 'link',
    name: record.name,
    onOpen: () => { openConnection.current?.({ text: record.name, kind: 'acp', recordId: record.id }); },
  };
}

export function drawEcho(terminal: Terminal, entry: Entry, openConnection: OpenConnection): Draw {
  return (marker) => {
    const { settlement } = entry;
    if (settlement.kind === 'pending') entry.handle = addThinkingMarker(terminal, marker, runningView(entry, openConnection));
    else if (settlement.kind === 'link') addThinkingMarker(terminal, marker, linkView(settlement.record, openConnection));
    else marker.dispose();
  };
}

function drawLink(terminal: Terminal, record: ReplyRecord, openConnection: OpenConnection): Draw {
  return (marker) => { addThinkingMarker(terminal, marker, linkView(record, openConnection)); };
}

export function begin(
  state: ReplyMarkers, replyIds: Set<string>, receipt: RecordReceipt,
): Entry | undefined {
  const { replyId, name, recordId } = receipt;
  if (state.entries.has(replyId) || replyIds.has(replyId)) return undefined;
  const entry: Entry = { recordId, name, handle: undefined, settlement: { kind: 'pending' } };
  state.entries.set(replyId, entry);
  return entry;
}

export function settle(
  state: ReplyMarkers,
  replyIds: Set<string>,
  reply: Pick<BackgroundReply, 'id' | 'record'> | undefined,
  terminal: Terminal,
  openConnection: OpenConnection,
): Draw | undefined {
  if (!reply) return undefined;
  replyIds.add(reply.id);
  const entry = state.entries.get(reply.id);
  if (!entry) return undefined;
  state.entries.delete(reply.id);
  const { record } = reply;
  if (!record) {
    entry.settlement = { kind: 'none' };
    entry.handle?.remove();
    return undefined;
  }
  entry.settlement = { kind: 'link', record };
  entry.handle?.show(linkView(record, openConnection));
  return drawLink(terminal, record, openConnection);
}
