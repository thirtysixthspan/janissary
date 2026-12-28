import { defineIntents, type TabPluginIntentEntry, type TabPluginServerCapabilities } from '../api/index.js';
import {
  isEmptyServeIntent, isServePayload, isServePortReport, isServeTerminalStatusRequest, serveUrl,
  type ServePayload, type ServePortReport, type ServeTerminalStatus, type ServeTerminalStatusRequest,
} from './shared.js';

// Posts the one stop notice a server that exited on its own gets, and records that it did, so the
// client's exit report and a later mount-time status question never post it twice.
function reportStopped(payload: ServePayload, capabilities: TabPluginServerCapabilities): boolean {
  if (payload.stopped || capabilities.terminalRunning(payload.ptyId)) return false;
  capabilities.updateTab(payload.instanceKey, () => ({ payload: { ...payload, stopped: true } }));
  const label = capabilities.originTab()?.label ?? payload.instanceKey;
  capabilities.notifyUser(`Web server "${label}" stopped.`, { tab: payload.instanceKey });
  return true;
}

type DispatchResult = Awaited<ReturnType<TabPluginServerCapabilities['dispatchLineWithOutput']>>;

function openMessage(url: string, result: DispatchResult): string | undefined {
  if (typeof result.result === 'string' && result.result.length > 0) return result.result;
  if (result.output.length > 0) return result.output;
  if (!result.dispatched) return `Could not open ${url}.`;
  return undefined;
}

// The page-tab and system-browser buttons run the application's own `open` command, so the address
// reaches the page plugin's claim and the external presentation exactly as a typed `open` would.
// The command's notes would land in this tab's transcript, which its terminal body never shows, so
// they go to the notifications feed instead.
async function openUrl(
  payload: ServePayload, presentation: 'page' | 'external', capabilities: TabPluginServerCapabilities,
): Promise<{ opened: boolean }> {
  const url = serveUrl(payload);
  if (url === undefined) return { opened: false };
  const result = await capabilities.dispatchLineWithOutput(`open ${presentation} ${url}`);
  const message = openMessage(url, result);
  if (message !== undefined) capabilities.notifyUser(message, { tab: payload.instanceKey });
  return { opened: result.dispatched };
}

export const serveIntents = defineIntents<
  ServePayload,
  {
    page: TabPluginIntentEntry<ServePayload, undefined>;
    external: TabPluginIntentEntry<ServePayload, undefined>;
    port: TabPluginIntentEntry<ServePayload, ServePortReport>;
    stopped: TabPluginIntentEntry<ServePayload, undefined>;
    'terminal-status': TabPluginIntentEntry<ServePayload, ServeTerminalStatusRequest>;
  }
>('serve', isServePayload, {
  page: {
    payload: isEmptyServeIntent,
    run: (payload, _request, capabilities) => openUrl(payload, 'page', capabilities),
  },
  external: {
    payload: isEmptyServeIntent,
    run: (payload, _request, capabilities) => openUrl(payload, 'external', capabilities),
  },
  // The port the client read from the server's startup line. Accepted once: after that the payload
  // is what every mount reads, and a later report cannot move the URL.
  port: {
    payload: isServePortReport,
    run: (payload, report, capabilities) => {
      if (payload.port !== undefined) return { stored: false };
      capabilities.updateTab(payload.instanceKey, () => ({ payload: { ...payload, port: report.port } }));
      return { stored: true };
    },
  },
  stopped: {
    payload: isEmptyServeIntent,
    run: (payload, _request, capabilities) => ({ reported: reportStopped(payload, capabilities) }),
  },
  // Asked on mount, because a server that died while no browser was attached left nobody to hear
  // its exit. A dead one is reported here, once, and the client closes the tab.
  'terminal-status': {
    payload: isServeTerminalStatusRequest,
    run: (payload, request, capabilities): ServeTerminalStatus => {
      const running = request.ptyId !== payload.ptyId || capabilities.terminalRunning(request.ptyId);
      if (!running) reportStopped(payload, capabilities);
      return { ptyId: payload.ptyId, running };
    },
  },
});
