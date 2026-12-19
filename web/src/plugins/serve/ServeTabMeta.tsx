import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { serveUrl, type ServePayload } from '@shared/plugins/serve/shared';
import {
  ConnectionPlug, RecordingFlag, RemoteSessionButton, browserIcon, copyIcon, openExternalIcon, selectedIcon,
  tryCopyText, useTransientValue, viewCaptureIcon, workspacedIcon, type TabPluginClientCapabilities,
} from '../api';

const COPIED_MS = 1500;

function IconButton({ label, icon, className, onClick }: {
  label: string;
  icon: typeof browserIcon;
  className: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`tab-open-files ${className}`} title={label} aria-label={label} onClick={onClick}>
      <FontAwesomeIcon icon={icon} />
    </button>
  );
}

// The web server tab's metadata row, in the shell row's structure and class names: where the server
// runs, its URL once the port is known, and the directory it serves on the left; the recording,
// connection and workspace flags; and the URL actions, transcript, split and session controls on the
// right. The URL is plain selectable text, and the buttons are the only actions.
export function ServeTabMeta({ payload, capabilities }: {
  payload: ServePayload;
  capabilities: TabPluginClientCapabilities;
}) {
  const url = serveUrl(payload);
  const [copied, showCopied] = useTransientValue<true>(COPIED_MS);
  const copyUrl = (address: string) => {
    void tryCopyText(address).then((landed) => { if (landed) showCopied(true); });
  };
  const fire = (intent: 'page' | 'external') => {
    void capabilities.intent(intent, null).catch(() => { /* nothing opened */ });
  };
  return (
    <div className="tab-meta serve-tab-meta" data-doc-shot="tab-meta">
      {capabilities.remote !== undefined && (
        <span className="tab-cwd" aria-label="Remote" title={`Remote: ${capabilities.remote.address}`}>
          {capabilities.remote.hostName ?? capabilities.remote.host}
        </span>
      )}
      {url !== undefined && <span className="tab-cwd serve-url">{url}</span>}
      <span className="tab-cwd serve-directory">{payload.displayDirectory}</span>
      <span className="tab-flags">
        <RecordingFlag onOpen={capabilities.openRecording} off={capabilities.recordingOff} />
        {capabilities.remote !== undefined && capabilities.remoteSession !== undefined && (
          <ConnectionPlug state={capabilities.remoteSession.state} />
        )}
        {payload.workspace && (
          <span className="tab-flag tab-flag--active" role="img" aria-label="Workspaced" title="Workspaced">
            <FontAwesomeIcon icon={workspacedIcon} />
          </span>
        )}
      </span>
      <span className="tab-meta-actions">
        {url !== undefined && (
          <>
            <IconButton label="Open in page tab" icon={browserIcon} className="serve-open-page" onClick={() => { fire('page'); }} />
            <IconButton label="Open in browser" icon={openExternalIcon} className="serve-open-external" onClick={() => { fire('external'); }} />
            <IconButton
              label={copied ? 'Copied URL' : 'Copy URL'}
              icon={copied ? selectedIcon : copyIcon}
              className="serve-copy-url"
              onClick={() => { copyUrl(url); }}
            />
          </>
        )}
        {capabilities.openTranscript && (
          <IconButton label="Open transcript" icon={viewCaptureIcon} className="tab-open-transcript" onClick={capabilities.openTranscript} />
        )}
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
  );
}
