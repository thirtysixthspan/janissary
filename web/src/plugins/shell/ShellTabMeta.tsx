import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  ConnectionPlug, RecordingFlag, RemoteSessionButton, StatusPanels, StatusWindowButton,
  connectionsWindowIcon, newTabIcon, openFilesIcon, plusMinusIcon, scheduleWindowIcon, statusButton, syncIcon, useStatusWindows, viewCaptureIcon, workspacedIcon,
  type TabPluginClientCapabilities,
} from '../api';
import type { ShellPayload } from '@shared/plugins/shell/shared';
import { formatShellCwd } from './format-shell-cwd';
import { openSiblingShell } from './open-sibling';

function siblingTitle(payload: ShellPayload): string {
  if (payload.provisioning) return 'Waiting for the workspace';
  return payload.workspace ? 'New shell in this workspace' : 'New shell here';
}

// The shell tab's own metadata row.
//
// Written here rather than imported from the host's `HarnessTabMeta`, which is the self-contained choice
// this plugin was built for: the same structure and the same class names, so it looks identical, with
// the actions supplied by declared capabilities rather than borrowed markup. The **Open transcript**
// button is drawn only once the host supplies `openTranscript`, which is once the shell's text
// transcript file exists.
export function ShellTabMeta({ payload, capabilities }: {
  payload: ShellPayload;
  capabilities: TabPluginClientCapabilities;
}) {
  // The tab's own label, which is what the hook re-arms on: two shell tabs each get their own
  // auto-show, and returning to this one shows its connections panel again as a harness tab's would.
  // The fallback is what a host that reports no label would get — one identity for every shell tab, so
  // the auto-show fires on mount rather than on each activation.
  const windows = useStatusWindows(capabilities.label ?? 'shell', {
    active: capabilities.active,
    connectionsHaveContent: payload.connections.length > 0,
    scheduleHasContent: payload.schedule.length > 0,
  });
  return (
    <div className="shell-tab-header">
      <div className="tab-meta" data-doc-shot="tab-meta">
        {capabilities.remote !== undefined && (
          <span className="tab-cwd" aria-label="Remote" title={`Remote: ${capabilities.remote.address}`}>
            {capabilities.remote.hostName ?? capabilities.remote.host}
          </span>
        )}
        <span className="tab-cwd">{formatShellCwd(payload.cwd, payload.root, payload.workspaceDir)}</span>
        <span className="tab-flags">
          <RecordingFlag onOpen={capabilities.openRecording} off={capabilities.recordingOff} />
          {capabilities.remote !== undefined && capabilities.remoteSession !== undefined && (
            <ConnectionPlug state={capabilities.remoteSession.state} />
          )}
          {payload.provisioning ? (
            <span className="tab-flag tab-flag--provisioning" role="img" aria-label="Provisioning workspace" title="Provisioning workspace">
              <FontAwesomeIcon icon={syncIcon} />
            </span>
          ) : payload.workspace && (
            <span className="tab-flag tab-flag--active" role="img" aria-label="Workspaced" title="Workspaced">
              <FontAwesomeIcon icon={workspacedIcon} />
            </span>
          )}
        </span>
        <span className="tab-meta-actions">
          <button
            type="button"
            className="tab-open-files"
            title={payload.workspace ? 'Open file navigator in this workspace' : 'Open file navigator here'}
            onClick={() => capabilities.openFileNavigator?.()}
          >
            <FontAwesomeIcon icon={openFilesIcon} />
          </button>
          <button
            type="button"
            className="tab-launch-agent"
            title={siblingTitle(payload)}
            disabled={payload.provisioning}
            onClick={() => { openSiblingShell(capabilities); }}
          >
            <FontAwesomeIcon icon={newTabIcon} />
          </button>
          {payload.workspace && (
            <button
              type="button"
              className="tab-open-diff"
              title="Show diff in the workspace"
              aria-label="Show diff in the workspace"
              disabled={payload.provisioning}
              onClick={() => capabilities.openDiffHere?.()}
            >
              <FontAwesomeIcon icon={plusMinusIcon} />
            </button>
          )}
          {capabilities.openTranscript && (
            <button
              type="button"
              className="tab-open-transcript"
              title="Open transcript"
              aria-label="Open transcript"
              onClick={capabilities.openTranscript}
            >
              <FontAwesomeIcon icon={viewCaptureIcon} />
            </button>
          )}
          {/* The two status windows, and the buttons that open them. Rendering the panels without these
              is how the host pushed rows into this payload that nothing could ever show: the shell does
              own a connection — its own zsh — so the window has something true to list. */}
          <StatusWindowButton
            icon={connectionsWindowIcon}
            className="tab-connections"
            activeTitle="connections"
            emptyTitle="no active connections"
            {...statusButton(payload.connections.length > 0, windows.connections)}
            onDoubleClick={() => { capabilities.openConnections?.(); }}
          />
          <StatusWindowButton
            icon={scheduleWindowIcon}
            className="tab-schedule"
            activeTitle="schedule"
            emptyTitle="no active schedules"
            {...statusButton(payload.schedule.length > 0, windows.schedule)}
          />
          {capabilities.splitAction}
          {capabilities.remote !== undefined && capabilities.remoteSession !== undefined && (
            <RemoteSessionButton
              state={capabilities.remoteSession.state}
              host={capabilities.remote.host}
              onAction={capabilities.remoteSession.onAction}
            />
          )}
        </span>
      </div>
      <StatusPanels
        connections={payload.connections}
        schedule={payload.schedule}
        connectionsWindow={windows.connections}
        scheduleWindow={windows.schedule}
        interactive
        onOpenRow={capabilities.openConnection}
      />
    </div>
  );
}
