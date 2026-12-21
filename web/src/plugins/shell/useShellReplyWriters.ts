import { useCallback } from 'react';
import { useLatestRef } from '../api';
import type { Terminal } from '@xterm/xterm';
import type { TabPluginClientCapabilities } from '../api';
import type { ShellAcpReceipt, ShellConnectionRow } from '@shared/plugins/shell/shared';
import type { ReplyPlacement } from './reply-placement';
import { begin, drawEcho, settle, type ReplyMarkers } from './reply-markers';
import { writeShellEcho, writeShellReply } from './write-shell-reply';

type BackgroundReceiver = Parameters<NonNullable<TabPluginClientCapabilities['onBackgroundReply']>>[0];
type BackgroundReply = Parameters<BackgroundReceiver>[0];
type PendingReceiver = Parameters<NonNullable<TabPluginClientCapabilities['onPendingAcpReplyName']>>[0];
type PendingNameUpdate = Parameters<PendingReceiver>[0] & { pending: true };

export type ShellReplyOutcome = Pick<BackgroundReply, 'id' | 'record'> | PendingNameUpdate;

type Inputs = {
  terminalRef: React.RefObject<Terminal | null>;
  placementRef: React.RefObject<ReplyPlacement>;
  markersRef: React.RefObject<ReplyMarkers>;
  replyIds: Set<string>;
  openLink?: (href: string) => void;
  openConnection?: (row: ShellConnectionRow) => void;
};

export function useShellReplyWriters({ terminalRef, placementRef, markersRef, replyIds, openLink, openConnection }: Inputs) {
  const openLinkRef = useLatestRef(openLink);
  const openConnectionRef = useLatestRef(openConnection);
  const echoCommand = useCallback((rawLine: string, receipt?: ShellAcpReceipt, questionId?: string) => {
    const terminal = terminalRef.current;
    if (!terminal) return;
    const state = markersRef.current;
    const entry = receipt && 'kind' in receipt ? begin(state, replyIds, receipt) : undefined;
    const onMarker = entry ? drawEcho(terminal, entry, openConnectionRef) : undefined;
    const wrote = writeShellEcho(terminal, placementRef.current, rawLine, onMarker, questionId);
    if (!wrote && receipt && entry) state.entries.delete(receipt.replyId);
    if (wrote && receipt && 'role' in receipt && !replyIds.has(receipt.replyId)) state.roleEchoes.add(receipt.replyId);
  }, [terminalRef, placementRef, markersRef, openConnectionRef, replyIds]);
  const displayReply = useCallback((rawLine: string, rawMarkdown: string, reply?: ShellReplyOutcome) => {
    if (reply && 'pending' in reply) {
      if (reply.role !== undefined && reply.echo !== undefined
        && !markersRef.current.roleEchoes.has(reply.id) && !replyIds.has(reply.id)) {
        echoCommand(reply.echo, {
          replyId: reply.id, role: reply.role, name: reply.name, echo: reply.echo,
        });
      }
      return;
    }
    if (reply) markersRef.current.roleEchoes.delete(reply.id);
    const terminal = terminalRef.current;
    if (!terminal) return;
    const onHeadMarker = settle(markersRef.current, replyIds, reply, terminal, openConnectionRef);
    writeShellReply(
      terminal, placementRef.current, rawLine, rawMarkdown, (href) => { openLinkRef.current?.(href); }, onHeadMarker, reply?.id,
    );
  }, [terminalRef, placementRef, markersRef, openConnectionRef, replyIds, echoCommand, openLinkRef]);
  return { displayReply, echoCommand };
}
