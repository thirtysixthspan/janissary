import React, { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import type { JanusClient } from '../shared/ws/ws';
import type { HarnessView, RemoteTargetView } from '@shared/protocol';
import { useXterm } from '../shared/terminal/useXterm';
import { SelectionOverlay } from '../shared/terminal/SelectionOverlay';
import { HarnessTabMeta } from './HarnessTabMeta';
import { harnessTabIntents } from './harness-tab-intents';
import { harnessKeyFilter } from './harness-key-filter';
import { remoteSessionControl } from '../shared/remote-session-control';
import type { StatusWindowButtonProps } from '../shared/status-windows/status-button';
import type { HarnessTabHandle } from '../shared/tab/handles';
import { useHarnessPtyDrop } from './useHarnessPtyDrop';
import { ptyActions } from '../shared/terminal/pty-actions';

type Properties = {
  harness: HarnessView; client: JanusClient; taskPickerOpen?: boolean; navOpen?: boolean; cwd?: string; cwdDisplay?: string; workspaceDir?: string; flags?: string[]; remote?: RemoteTargetView; label: string;
  connectionsButton?: StatusWindowButtonProps; scheduleButton?: StatusWindowButtonProps;
  active?: boolean;
  hasParent?: boolean;
  onSplit?: () => void;
  nestedStrip?: React.ReactNode;
};

// Full-tab harness terminal: no card chrome, no command bar — the body is the PTY. All keys reach
// the harness except the tab-switch chords (Shift+←/→, Cmd+Shift+[/]), the task-picker chord
// (Ctrl+A), the tab-navigator chord (Ctrl+G), the clipboard-history chords
// (Ctrl+Shift+V and Cmd+Shift+V), and every key while either picker overlay is open over this tab (Up/Down/Left/Right/
// Enter/Escape must reach the picker instead of the PTY), which all bubble to the window handler.
export const HarnessTab = forwardRef<HarnessTabHandle, Properties>(function HarnessTab({
  harness, client, taskPickerOpen, navOpen, cwd, cwdDisplay, workspaceDir, flags, remote, label, connectionsButton, scheduleButton,
  active, hasParent, onSplit, nestedStrip,
}, ref) {
  const hostReference = useRef<HTMLDivElement>(null);
  const actions = useMemo(() => ptyActions(client), [client]);
  const { focus: focusTerm, selection } = useXterm({
    ptyId: harness.ptyId,
    actions,
    containerRef: hostReference,
    keyFilter: (e) => harnessKeyFilter(e, !!taskPickerOpen, !!navOpen),
    active: active !== false,
    exited: harness.status === 'exited',
    onMount: (term) => { term.focus(); },
  });

  useImperativeHandle(ref, () => ({ focus: focusTerm }), [focusTerm]);

  // A tab still provisioning has no PTY to write to, so the drop marker below is left off its body.
  const ptyId = harness.ptyId;
  useHarnessPtyDrop(ptyId, client, focusTerm, workspaceDir);

  // A workspaced tab, local or remote: the clone either lands here or has already landed there, and
  // either way it is the workspace the diff button opens.
  const workspacedTab = flags?.some((flag) => flag === 'workspaced' || flag === 'provisioning') === true;
  const provisioning = remote?.provisioning === true || flags?.includes('provisioning') === true;
  // Every harness and ssh tab records, so the flag is drawn from the moment the tab opens — a `-w`
  // tab still provisioning included, which is when it is drawn but not yet pressable.
  const intents = harnessTabIntents(
    client, label, 'openTranscriptFileFor', harness.recording, workspacedTab,
    harness.memoryOpenable === true,
  );
  const isExited = harness.status === 'exited';
  return (
    <div className="harness-tab" data-doc-shot="harness-view">
      {nestedStrip}
      <HarnessTabMeta
        cwd={cwd}
        cwdDisplay={cwdDisplay}
        flags={flags}
        remote={remote}
        connectionInFlags
        role={harness.role}
        model={harness.model}
        effort={harness.effort}
        keepAlive={harness.keepAlive}
        onOpenFileNavigator={intents.onOpenFileNavigator}
        onLaunchShellHere={remote !== undefined || cwd !== undefined ? intents.onLaunchShellHere : undefined}
        launchTitle={provisioning ? 'Waiting for the workspace' : remote ? 'New shell in this workspace' : undefined}
        launchDisabled={provisioning}
        onOpenDiffHere={workspacedTab ? intents.onOpenDiffHere : undefined}
        onOpenTranscript={intents.onOpenTranscript}
        hasRecorder
        recordingOff={harness.recordingOff}
        onOpenRecording={intents.onOpenRecording}
        onOpenMemory={intents.onOpenMemory}
        connectionsButton={connectionsButton}
        scheduleButton={scheduleButton}
        onSplit={onSplit}
        remoteSession={remote === undefined
          ? undefined
          : remoteSessionControl(client, label, remote)}
        hasParent={hasParent}
      />
      {isExited && (
        <div className="harness-exited">
          {harness.sessionTerminated ?? `exited${harness.exitCode === undefined ? '' : ` (${harness.exitCode})`}`}
        </div>
      )}
      {harness.provisionError !== undefined && (
        <div className="harness-exited">{harness.provisionError}</div>
      )}
      <div className="harness-body" data-harness-drop={ptyId || undefined} ref={hostReference} onClick={() => { /* focus handled by xterm */ }}>
        <SelectionOverlay state={selection.view} screen={selection.screen} />
      </div>
    </div>
  );
});
