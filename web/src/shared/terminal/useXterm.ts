import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import type { PtyActions } from './pty-actions';
import { altArrowSequence, copySelectionChord, isMacPlatform, shiftEnterSequence } from './terminal/keys';
import { copyText } from '../system-clipboard';
import { createAppTerminal } from './app-terminal';
import { registerTerminalSelection, unregisterTerminalSelection } from './terminal/selection';
import { terminalColors } from './colors';
import { useSelectionLayer } from './useSelectionLayer';

type UseXtermOptions = {
  ptyId: string;
  actions: PtyActions;
  containerRef: React.RefObject<HTMLDivElement | null>;
  keyFilter?: (e: KeyboardEvent) => boolean;
  onMount?: (term: Terminal) => void;
  active?: boolean;
  exited?: boolean;
};

export type UseXtermResult = {
  focus: () => void;
  selection: ReturnType<typeof useSelectionLayer>;
};

// Shared xterm.js setup used by TerminalCard and HarnessTab. Creates a Terminal + FitAddon,
// attaches the PTY stream, forwards input, and observes container resizes.
// Returns a stable `focus` function that forwards to the live terminal, plus the Shift+drag
// selection layer's view and clear callback.
export function useXterm({ ptyId, actions, containerRef, keyFilter, onMount, active, exited }: UseXtermOptions): UseXtermResult {
  const termRef = useRef<Terminal | null>(null);
  // Keep a ref to the latest filter so the handler closure never goes stale.
  const keyFilterRef = useRef(keyFilter);
  keyFilterRef.current = keyFilter;
  const selection = useSelectionLayer({ containerRef, termRef, inactive: active === false, exited });
  // Keep a ref to the latest selection object as well, for the same reason: the setup effect below
  // must never depend on the layer's state, and its setup callbacks read the live layer here.
  const selectionRef = useRef(selection);
  selectionRef.current = selection;

  useEffect(() => {
    // The terminal and the selection overlay above it both read the same custom properties, so a
    // frozen snapshot is provably laid out and painted with what the live screen has. The colors are
    // fixed at mount: a harness terminal does not follow a theme switch.
    const theme = terminalColors();
    const app = createAppTerminal(containerRef.current!, {
      cursorBlink: true,
      theme: { background: theme.bg, foreground: theme.fg },
      // A program that copies something on the machine it runs on cannot reach the clipboard of the
      // person watching it from another one; without this a remote harness's copy silently does
      // nothing.
      copyText,
      // Selection comes from the Shift+drag layer above the terminal, so xterm's own
      // forcing-modifier drag (the old macOptionClickForcesSelection) stays off: leaving it set
      // would give macOS a second selection that the harness's redraws could revoke.
    });
    const term = app.terminal;
    termRef.current = term;
    const container = containerRef.current;
    if (container) registerTerminalSelection(container, {
      // The layer answers first; with nothing held the emulator's own selection is still
      // readable, which is what keeps native drags on surfaces that never take the mouse working.
      hasSelection: () => selectionRef.current.holds() || term.hasSelection(),
      getSelection: () => (selectionRef.current.holds() ? selectionRef.current.text() : term.getSelection()),
      clear: () => selectionRef.current.clear(),
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    try { fit.fit(); } catch { /* not laid out yet */ }

    const syncSize = () => {
      try {
        fit.fit();
        actions.resize(ptyId, term.cols, term.rows);
      } catch { /* ignore */ }
    };
    syncSize();

    const detach = actions.attach(ptyId, (data) => term.write(data));
    // The PTY may have been running long before this terminal existed (a reloaded page, a second
    // window, a reconnect), and the program drawing into it emits diffs, not a fresh screen. Adopt
    // the server's mirror of the screen now, and again after every reconnect, whose gap can leave
    // this terminal behind the same way.
    actions.resync(ptyId);
    const stopReconnect = actions.onReconnect(() => actions.resync(ptyId));
    const onInput = term.onData((data) => actions.input(ptyId, data));
    const sendKey = (data: string) => actions.input(ptyId, data);
    const isMac = isMacPlatform();
    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true;
      const shiftEnter = shiftEnterSequence(e);
      if (shiftEnter !== null) {
        sendKey(shiftEnter);
        return false;
      }
      if (keyFilterRef.current && !keyFilterRef.current(e)) return false;
      // Only claimed while something is selected, so Ctrl+C stays the harness's interrupt and a
      // selection-less Cmd+C reaches it unchanged. The layer answers before the emulator does, and
      // copying from the layer releases the pick it just copied — the overlay clears with it.
      const layerHeld = selectionRef.current.holds();
      if (copySelectionChord(e, isMac) && (layerHeld || term.hasSelection())) {
        copyText(layerHeld ? selectionRef.current.text() : term.getSelection());
        if (layerHeld) selectionRef.current.clear();
        return false;
      }
      const wordMotion = altArrowSequence(e, isMac);
      if (wordMotion !== null) {
        sendKey(wordMotion);
        return false;
      }
      return true;
    });

    // A resize leaves the selection anchored to a grid that no longer exists.
    const ro = new ResizeObserver(() => { selectionRef.current.clear(); syncSize(); });
    ro.observe(containerRef.current!);

    onMount?.(term);

    return () => {
      termRef.current = null; detach(); onInput.dispose(); ro.disconnect(); stopReconnect(); app.dispose();
      if (container) unregisterTerminalSelection(container);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyFilterRef carries the latest filter and selectionRef the latest selection layer; setup callbacks apply per PTY/client
  }, [ptyId, actions]);

  // Report the colors this terminal resolved, once per PTY, so the session's recording carries the
  // foreground and background it ran under rather than whatever theme is active when it is replayed,
  // along with the 16 ANSI colors the asciicast header's `palette` wants.
  // The values are read at mount and not watched: a theme change afterwards must not rewrite the
  // colors an already-started session was recorded under.
  useEffect(() => {
    if (!ptyId) return;
    const { fg, bg, palette } = terminalColors();
    actions.reportColors(ptyId, fg, bg, palette);
  }, [ptyId, actions]);

  const focus = useCallback(() => termRef.current?.focus(), []);
  return useMemo(() => ({ focus, selection }), [focus, selection]);
}
