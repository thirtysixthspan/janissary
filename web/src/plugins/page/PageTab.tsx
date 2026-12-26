import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faArrowRight, faRotateRight } from '@fortawesome/free-solid-svg-icons';
import type { PagePayload } from '@shared/plugins/page/shared';
import { fireIntent, usePluginChordClaims, type TabPluginClientCapabilities } from '../api';
import { usePageContentSync } from './usePageContentSync';
import { usePageFrame } from './usePageFrame';
import { usePageReloadRequest } from './usePageReloadRequest';
import { PageAddressInput } from './PageAddressInput';
import { LocalPageFrame } from './LocalPageFrame';
import { useLocalPageHtml } from './useLocalPageHtml';

// The marker the bundled extension's content script obeys a back or forward request under — must
// match `chrome-extension/content-script.js`'s `HISTORY_SOURCE` constant.
const HISTORY_SOURCE = 'janissary-page-history';

// The embedded web page tab body: a compact metadata header (address, navigation, split, close)
// above an iframe filling the rest of the tab. The app neither scripts nor reads the embedded page;
// everything below either asks the bundled extension's content script to step the page's history or
// relays what that script volunteers.
export function PageTab({
  payload: page, capabilities,
}: { payload: PagePayload; capabilities: TabPluginClientCapabilities }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const frame = usePageFrame(page.url);
  const local = page.path !== undefined;
  const address = page.path ?? page.url;
  const localHtml = useLocalPageHtml(local ? capabilities.resourceUrl(page.url) : undefined, frame.key);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const cancelledRef = useRef(false);
  const active = capabilities.active;
  const close = capabilities.close;

  // A tab-scoped intent is fire-and-forget here: the server answers by replacing this tab's payload,
  // so there is no result to await and a refused request must not surface as an unhandled rejection.
  const send = useCallback((intent: string, payload: unknown) => {
    fireIntent(capabilities, intent, payload);
  }, [capabilities]);
  const { followFrame } = frame;
  const sync = useCallback((url: string, text: string) => {
    if (!local) followFrame(url);
    send('sync', { url, text });
  }, [local, followFrame, send]);
  const navigate = useCallback((url: string) => { send('navigate', { url }); }, [send]);
  usePageContentSync(iframeRef, page.url, sync);
  usePageReloadRequest(iframeRef, frame.key, frame.reload);
  usePluginChordClaims('page', capabilities.label ?? 'page', capabilities.claimedChords ?? [], active, frame.reload);

  // Keyboard events inside a cross-origin iframe never reach the host's window listener, so Cmd+W
  // would close the browser window instead of this tab. The browser-level close is intercepted here
  // and turned back into closing the tab the shortcut was aimed at.
  useEffect(() => {
    if (!active) return;
    let reEntryGuard = false;
    const onBeforeUnload = (e: Event) => {
      if (reEntryGuard) return;
      reEntryGuard = true;
      e.preventDefault();
      close();
    };
    globalThis.addEventListener('beforeunload', onBeforeUnload);
    return () => globalThis.removeEventListener('beforeunload', onBeforeUnload);
  }, [active, close]);

  // A real site is cross-origin, so reading its frame's `history` throws; a posted message crosses.
  const step = (direction: 'back' | 'forward') => {
    iframeRef.current?.contentWindow?.postMessage({ source: HISTORY_SOURCE, step: direction }, '*');
  };
  const goBack = () => step('back');
  const goForward = () => step('forward');

  const startEdit = () => { cancelledRef.current = false; setDraft(address); setEditing(true); };
  const commit = () => {
    if (cancelledRef.current) return;
    setEditing(false);
    const target = draft.trim();
    if (target && target !== address) navigate(target);
  };
  const cancel = () => { cancelledRef.current = true; setEditing(false); };

  return (
    <div className="page-tab" data-doc-shot="page-view">
      <div className="page-header">
        <div className="page-meta">
          {editing ? (
            <PageAddressInput value={draft} onChange={setDraft} onCommit={commit} onCancel={cancel} />
          ) : (
            <span className="page-url" onDoubleClick={startEdit}>{address}</span>
          )}
        </div>
        <div className="page-actions">
          <div className="page-nav">
            <button type="button" className="page-back" title="Back" aria-label="Back" onClick={goBack}>
              <FontAwesomeIcon icon={faArrowLeft} />
            </button>
            <button type="button" className="page-forward" title="Forward" aria-label="Forward" onClick={goForward}>
              <FontAwesomeIcon icon={faArrowRight} />
            </button>
            <button type="button" className="page-reload" title="Reload" aria-label="Reload" onClick={frame.reload}>
              <FontAwesomeIcon icon={faRotateRight} />
            </button>
          </div>
          {capabilities.splitAction}
          <button
            type="button"
            className="page-close"
            title="Close"
            aria-label="Close tab"
            onClick={() => close()}
          >
            ×
          </button>
        </div>
      </div>
      {/* Replaced for a typed address or a reload, but kept when the page reported the address
          itself, so the page's own history survives the address following it. */}
      {local ? (
        <LocalPageFrame key={frame.key} ref={iframeRef} content={localHtml} name={page.domain} />
      ) : (
        <iframe
          key={frame.key}
          ref={iframeRef}
          className="page-frame"
          src={frame.src}
          title={page.domain}
        />
      )}
      {!active && <div className="page-focus-catcher" aria-label={`Focus ${page.domain}`} />}
    </div>
  );
}
