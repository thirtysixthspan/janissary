import { useEffect, useLayoutEffect, type RefObject } from 'react';
import { FitAddon } from '@xterm/addon-fit';
import type { ServePayload, ServeTerminalStatus } from '@shared/plugins/serve/shared';
import {
  createAppTerminal, terminalColors, useLatestRef, type PluginTerminal, type TabPluginClientCapabilities,
} from '../api';
import { scanReportedPort } from './scan-port';

type Options = {
  payload: ServePayload;
  capabilities: TabPluginClientCapabilities;
  containerRef: RefObject<HTMLDivElement | null>;
};

function serveTerminalTheme() {
  const colors = terminalColors();
  return { background: colors.bg, foreground: colors.fg, cursor: colors.bg, cursorAccent: colors.bg };
}

// Closes the tab once the server has exited, after telling the server it stopped on its own so the
// stop is reported. The tab closes whether or not that report got through.
function closeStopped(capabilities: TabPluginClientCapabilities, ptyId: string): void {
  const close = () => { capabilities.close({ terminalExited: ptyId }); };
  void capabilities.intent('stopped', null).then(close, close);
}

// The server tab's read-only terminal: renders what the server prints, reads the port from its
// startup line while the payload has none, and closes the tab when the server exits. Capabilities are
// read through refs, because the host rebuilds that object on every visibility change and rebuilding
// the terminal then would lose its scrollback.
export function useServeTerminal({ payload, capabilities, containerRef }: Options): void {
  const { ptyId } = payload;
  const capabilitiesRef = useLatestRef(capabilities);
  const portKnownRef = useLatestRef(payload.port !== undefined);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const attach = capabilitiesRef.current.attachTerminal;
    if (!container || !attach) return;
    const app = createAppTerminal(container, {
      disableStdin: true, cursorInactiveStyle: 'none', theme: serveTerminalTheme,
    });
    const terminal = app.terminal;
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    let handle: PluginTerminal | null = null;
    let disposed = false;
    let portSent = false;
    const resize = () => {
      try { fit.fit(); } catch { /* not laid out yet */ }
      handle?.resize(terminal.cols, terminal.rows);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    const scan = () => {
      if (disposed || portSent || portKnownRef.current) return;
      const port = scanReportedPort(terminal);
      if (port === undefined) return;
      portSent = true;
      void capabilitiesRef.current.intent('port', { port }).catch(() => { /* the payload keeps no port */ });
    };
    void attach(ptyId, (data) => { terminal.write(data, scan); }).then((attached) => {
      if (disposed) { attached.detach(); return; }
      handle = attached;
      attached.onExit(() => { closeStopped(capabilitiesRef.current, ptyId); });
      resize();
    }).catch(() => { /* the server refused a terminal this tab does not own */ });
    return () => {
      disposed = true;
      observer.disconnect();
      handle?.detach();
      app.dispose();
    };
  }, [ptyId, containerRef, capabilitiesRef, portKnownRef]);

  // A server that exited while no browser was attached told nobody, so the tab asks on mount.
  useEffect(() => {
    let cancelled = false;
    void capabilitiesRef.current.intent<ServeTerminalStatus>('terminal-status', { ptyId }).then((status) => {
      if (!cancelled && status.ptyId === ptyId && !status.running) {
        capabilitiesRef.current.close({ terminalExited: ptyId });
      }
    }).catch(() => { /* asked again on the next mount */ });
    return () => { cancelled = true; };
  }, [ptyId, capabilitiesRef]);
}
