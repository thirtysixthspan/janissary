import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { tabFlagDisplay } from '../shared/tab/flag-display';
import { openFilesIcon, newTabIcon, plusMinusIcon, viewCaptureIcon, connectionsWindowIcon, scheduleWindowIcon } from '../shared/icons';
import { StatusWindowButton } from '../shared/status-windows/StatusWindowButton';
import { SplitTabButton } from '../shared/SplitTabButton';
import { RecordingFlag } from '../shared/RecordingFlag';
import { MemoryFlag, type MemoryFlagState } from '../shared/MemoryFlag';
import type { StatusWindowButtonProps } from '../shared/status-windows/status-button';
import type { HarnessView, RemoteTargetView } from '@shared/protocol';
import { keepAliveLabel } from './keep-alive-label';
import { RemoteChip } from '../shared/RemoteChip';
import { ConnectionPlug } from '../shared/ConnectionPlug';
import { RemoteSessionButton, type RemoteSessionState } from '../shared/RemoteSessionButton';

type Properties = {
  cwd?: string; cwdDisplay?: string; flags?: string[]; role?: string; model?: string; effort?: string;
  keepAlive?: NonNullable<HarnessView['keepAlive']>; remote?: RemoteTargetView;
  connectionInFlags?: boolean;
  onOpenFileNavigator?: () => void; onLaunchShellHere?: () => void; onOpenTranscript?: () => void;
  // Set only on a workspaced tab: the diff button opens the diff tab on this tab's own workspace,
  // and is absent on one with no workspace to diff.
  onOpenDiffHere?: () => void;
  // Set for the tab kinds that record at all — a harness or an ssh tab — even before the session has
  // produced a file. An tab leaves it unset and shows no recording flag at all.
  hasRecorder?: boolean;
  // Set when the tab will never record because `logEnabled` is false: the flag reads "not recording".
  recordingOff?: boolean;
  // Set only once this tab has a recording, and then it opens it — the same arrangement the
  // transcript button uses, so one absent handler means "there is nothing here to open yet".
  onOpenRecording?: () => void;
  onOpenMemory?: () => void;
  launchTitle?: string;
  launchDisabled?: boolean;
  connectionsButton?: StatusWindowButtonProps; scheduleButton?: StatusWindowButtonProps;
  onSplit?: () => void;
  // Set only for a remote tab: what its channel is doing, and where to send the detach or attach
  // the control raises. Whether an action is in flight is the button's own business — nothing out
  // here knows it, so nothing out here is asked for it.
  remoteSession?: {
    state: RemoteSessionState;
    onAction(action: 'detach' | 'attach'): void;
  };
  // Set when this tab has a parent: the plug and host chip stay, but the connection-level
  // detach/attach control is omitted, since pressing it would park the parent's shared session.
  hasParent?: boolean;
};

const memoryStates: Record<string, MemoryFlagState | undefined> = {
  memory: 'memory',
  memoryAbsent: 'memoryAbsent',
  memoryDisconnected: 'memoryDisconnected',
};

function workspaceFromDisplay(cwdDisplay: string | undefined): { name: string; remainder: string } | undefined {
  if (cwdDisplay === undefined || !cwdDisplay.startsWith('$workspace/')) return undefined;
  const rest = cwdDisplay.slice('$workspace/'.length);
  const slash = rest.indexOf('/');
  const name = slash === -1 ? rest : rest.slice(0, slash);
  if (!name) return undefined;
  return { name, remainder: slash === -1 ? '' : rest.slice(slash + 1) };
}

function modelLastSegment(model: string): string {
  return model.slice(model.lastIndexOf('/') + 1);
}

function MetaChip({ label, value, tooltipValue }: { label: string; value: string; tooltipValue?: string }) {
  return (
    <span className="tab-meta-chip" aria-label={label} title={`${label}: ${tooltipValue ?? value}`}>
      {value}
    </span>
  );
}

export function HarnessTabMeta({
  cwd, cwdDisplay, flags, role, model, effort, keepAlive, remote, connectionInFlags, onOpenFileNavigator, onLaunchShellHere, onOpenTranscript,
  onOpenDiffHere, hasRecorder, recordingOff, onOpenRecording, onOpenMemory,
  launchTitle, launchDisabled,
  connectionsButton, scheduleButton, onSplit, remoteSession, hasParent,
}: Properties) {
  const workspaced = flags?.some((flag) => flag === 'workspaced' || flag === 'provisioning') ?? false;
  const workspace = workspaceFromDisplay(cwdDisplay);
  const cwdText = workspace === undefined ? (cwdDisplay ?? cwd) : workspace.remainder;
  return (
    <div className="tab-meta">
      {remote !== undefined && remoteSession !== undefined && !connectionInFlags && (
        <ConnectionPlug state={remoteSession.state} />
      )}
      {remote !== undefined && <RemoteChip remote={remote} />}
      {cwdText ? <span className="tab-cwd">{cwdText}</span> : null}
      {role !== undefined && <MetaChip label="Role" value={role} />}
      {model !== undefined && <MetaChip label="Model" value={modelLastSegment(model)} tooltipValue={model} />}
      {effort !== undefined && <MetaChip label="Effort" value={effort} />}
      <span className="tab-flags">
        {remote !== undefined && remoteSession !== undefined && connectionInFlags && (
          <ConnectionPlug state={remoteSession.state} />
        )}
        {/* The recording flag is not one of `flags`: it is the host's own fact about this tab's PTY,
            and it is drawn for the tab kinds that record at all — a harness or ssh tab even before it
            has a file, a plugin tab never. */}
        {hasRecorder && <RecordingFlag onOpen={onOpenRecording} off={recordingOff} />}
        {(flags ?? []).map((flag) => {
          const memoryState = memoryStates[flag];
          if (memoryState !== undefined) {
            return <MemoryFlag key={flag} flag={memoryState} onOpen={onOpenMemory} />;
          }
          const display = tabFlagDisplay[flag];
          if (!display) return null;
          const label = flag === 'workspaced' && workspace !== undefined
            ? `Workspace: ${workspace.name}`
            : (flag === 'keepAlive' || flag === 'keepAliveActive') && keepAlive !== undefined
              ? keepAliveLabel(keepAlive)
              : display.label;
          return (
            <span key={flag} className={display.className ? `tab-flag ${display.className}` : 'tab-flag'} role="img" aria-label={label} title={label}>
              <FontAwesomeIcon icon={display.icon} />
            </span>
          );
        })}
      </span>
      <span className="tab-meta-actions">
        {onOpenFileNavigator && (
          <button
            type="button"
            className="tab-open-files"
            title={workspaced ? 'Open file navigator in this workspace' : 'Open file navigator here'}
            onClick={onOpenFileNavigator}
          >
            <FontAwesomeIcon icon={openFilesIcon} />
          </button>
        )}
        {onLaunchShellHere && (
          <button
            type="button"
            className="tab-launch-shell"
            title={launchTitle ?? (workspaced ? 'New shell in this workspace' : 'New shell here')}
            disabled={launchDisabled}
            onClick={onLaunchShellHere}
          >
            <FontAwesomeIcon icon={newTabIcon} />
          </button>
        )}
        {onOpenDiffHere && (
          <button
            type="button"
            className="tab-open-diff"
            title="Show diff in the workspace"
            aria-label="Show diff in the workspace"
            disabled={launchDisabled}
            onClick={onOpenDiffHere}
          >
            <FontAwesomeIcon icon={plusMinusIcon} />
          </button>
        )}
        {onOpenTranscript && (
          <button
            type="button"
            className="tab-open-transcript"
            title="Open transcript"
            aria-label="Open transcript"
            onClick={onOpenTranscript}
          >
            <FontAwesomeIcon icon={viewCaptureIcon} />
          </button>
        )}
        {connectionsButton && (
          <StatusWindowButton
            icon={connectionsWindowIcon}
            className="tab-connections"
            hasContent={connectionsButton.hasContent}
            activeTitle="connections"
            emptyTitle="no active connections"
            onEnter={connectionsButton.onEnter}
            onLeave={connectionsButton.onLeave}
            onClick={connectionsButton.onClick}
          />
        )}
        {scheduleButton && (
          <StatusWindowButton
            icon={scheduleWindowIcon}
            className="tab-schedule"
            hasContent={scheduleButton.hasContent}
            activeTitle="schedule"
            emptyTitle="no active schedules"
            onEnter={scheduleButton.onEnter}
            onLeave={scheduleButton.onLeave}
            onClick={scheduleButton.onClick}
          />
        )}
        {onSplit && <SplitTabButton onClick={onSplit} />}
        {remote !== undefined && remoteSession !== undefined && !hasParent && (
          <RemoteSessionButton
            state={remoteSession.state}
            host={remote.host}
            onAction={remoteSession.onAction}
          />
        )}
      </span>
    </div>
  );
}
