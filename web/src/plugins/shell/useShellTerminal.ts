import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import type { ShellAcpReceipt, ShellConnectionRow } from '@shared/plugins/shell/shared';
import {
  copySelectionChord, createAppTerminal, isMacPlatform, registerTerminalSelection, terminalColors,
  unregisterTerminalSelection, type PluginTerminal, type TerminalColors,
} from '../api';
import { shellTerminalTheme } from './shell-terminal-theme';
import { registerShellMarkerHandlers } from './shell-marker-handlers';
import { attachPromptMask } from './prompt-mask';
import { holdFocusOffSinglePress } from './press-focus';
import { holdReplySelection, shellSelectionText, type ReplySelection } from './reply-selection';
import { ReplyPlacement } from './reply-placement';
import type { TranscriptLines } from './transcript-lines';
import { createReplyMarkers } from './reply-markers';
import { useShellReplyWriters, type ShellReplyOutcome } from './useShellReplyWriters';
import { useShellTerminalView } from './useShellTerminalView';

export type AttachTerminal = (
  ptyId: string, onData: (data: string) => void,
) => PluginTerminal | Promise<PluginTerminal>;

type Options = {
  // Absent while the shell's workspace clone is still landing: there is no terminal to attach yet,
  // and the attachment is made when the ready payload supplies one.
  ptyId: string | undefined;
  replyIds: Set<string>;
  // The SSH PTY rendered while the remote workspace is provisioning; replaced by `ptyId` on ready.
  connectPtyId?: string;
  containerRef: React.RefObject<HTMLDivElement | null>;
  attachTerminal: AttachTerminal | undefined;
  copyText: (text: string) => void;
  // Reports this terminal's resolved colors for its session's recording, once, after it mounts. The
  // same report the host's own terminal surfaces make, and for the same reason: the values live only
  // in the web stylesheet, so a replay would otherwise be rendered under whatever theme is active
  // when it is watched rather than the one the session ran under.
  reportColors?: (id: string, colors: TerminalColors) => void;
  // Opens a link clicked in a rendered reply. Absent, a click on one still never navigates the window.
  openLink?: (href: string) => void;
  // Opens the connection tab behind a click on a marker beside an ACP command line. Absent, a click on
  // one does nothing.
  openConnection?: (row: ShellConnectionRow) => void;
  // This tab's own label. A running marker names its role rather than a record, and the host accepts a
  // tab reference only when its label is the tab's own, so the running click does nothing without it.
  label?: string;
  onCommandRunning: (running: boolean) => void;
  onCwd: (cwd: string) => void;
  onCommand?: (command: string) => void;
  // Called when the shell behind this terminal exits. A plugin tab has nowhere else to hear it: the
  // event is broadcast once, to whoever happened to be connected at the time.
  onExit: (ptyId: string) => void;
  // The nonce zsh's startup files installed the hooks with, minted by the server with the shell. Read
  // once, at mount: every mount only attaches, and nothing is ever typed into the shell for it.
  hookNonce: string;
};

// What the tab writes to the shell through. One attachment, created once here: resizing and typing
// both go out through this handle rather than opening a second one, which would double every byte
// the shell received and leave two subscriptions for the tab to leak.
export type ShellTerminalHandle = {
  write(data: string): void;
  display(data: string): void;
  // Writes a reply beneath its command line. With the `reply` the tab received for an ACP command, it
  // also settles the marker that command's echo carries: a link to the reply's record, or nothing.
  displayReply(line: string, markdown: string, reply?: ShellReplyOutcome): void;
  // Writes the line of a command whose reply arrives later through `displayReply`. With the `receipt`
  // the command's dispatch returned, the line carries a running marker until that reply settles. With
  // `questionId`, the line is a typed question's, and its answer continues beneath it without a repeat.
  echoCommand(line: string, receipt?: ShellAcpReceipt, questionId?: string): void;
  focus(): void;
  selection(): string;
  clearSelection(): void;
  scrollLines(amount: number): void;
  scrollToBottom(): void;
  rows(): number;
  // What the terminal shows, as logical lines, and the way to bring one of them into view.
  transcript(): TranscriptLines;
  revealRow(row: number): void;
};

export function useShellTerminal({
  ptyId, replyIds, connectPtyId, containerRef, attachTerminal, copyText, reportColors, openLink, openConnection, label,
  onExit, onCommandRunning, onCwd, onCommand, hookNonce,
}: Options): ShellTerminalHandle & { terminalReady: boolean } {
  const handleRef = useRef<PluginTerminal | null>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const replyRef = useRef<ReplySelection | null>(null);
  const placementRef = useRef(new ReplyPlacement());
  const markersRef = useRef(createReplyMarkers());
  const [attachedPtyId, setAttachedPtyId] = useState<string | null>(null);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  const runningRef = useRef(onCommandRunning);
  runningRef.current = onCommandRunning;
  const cwdRef = useRef(onCwd);
  cwdRef.current = onCwd;
  const commandRef = useRef(onCommand);
  commandRef.current = onCommand;
  // `attachTerminal` is read through a ref rather than closed over, and deliberately kept out of the
  // effect's dependencies below. It arrives on a capability object the host rebuilds whenever the tab
  // becomes visible or hidden, so depending on its identity tore the emulator down and built a new one
  // on every tab switch — losing the buffer, and with it the scrollback, each time. Nothing about the
  // attachment changes when visibility does.
  const attachRef = useRef(attachTerminal);
  attachRef.current = attachTerminal;
  const copyTextRef = useRef(copyText);
  copyTextRef.current = copyText;
  const hookNonceRef = useRef(hookNonce);
  hookNonceRef.current = hookNonce;

  // Once per PTY, after mount, and read rather than watched: a theme change afterwards must not
  // rewrite the colors a session already started under. Reading at mount also beats the recorder's
  // own first output, which is what writes the header these colors go into.
  const reportColorsRef = useRef(reportColors);
  reportColorsRef.current = reportColors;
  useEffect(() => {
    if (!ptyId) return;
    reportColorsRef.current?.(ptyId, terminalColors());
  }, [ptyId]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const attach = attachRef.current;
    // No container means the body has not been laid out yet, no `attachTerminal` means this plugin
    // was given no way to reach a terminal, and no `ptyId` means there is no terminal yet. In each case
    // there is nothing to open and nothing to clean up.
    if (!container || !attach) return;
    const attachId = ptyId ?? connectPtyId;
    if (!attachId) return;
    setAttachedPtyId(null);
    const shellStarted = ptyId !== undefined;

    const app = createAppTerminal(container, {
      allowProposedApi: true,
      cursorBlink: true,
      // The cursor shows only while the terminal holds the keyboard; the prompt mask below hides the
      // prompt on the same rule.
      cursorInactiveStyle: 'none',
      disableStdin: false,
      // A function, so the terminal follows the app's theme switches.
      theme: shellTerminalTheme,
      // A program in this shell — local, remote, or SSH — copies through OSC 52 to this clipboard.
      copyText: (text) => { copyTextRef.current(text); },
    });
    const terminal = app.terminal;
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    const releasePressFocus = holdFocusOffSinglePress(container, terminal);
    const reply = holdReplySelection(container, terminal);
    replyRef.current = reply;
    const selectedText = () => shellSelectionText(reply, terminal);
    const clearSelections = () => {
      reply.clear();
      terminal.clearSelection();
    };
    const isMac = isMacPlatform();
    terminal.attachCustomKeyEventHandler((event) => {
      if (event.type !== 'keydown' || !copySelectionChord(event, isMac)) return true;
      const text = selectedText();
      if (!text) return true;
      copyTextRef.current(text);
      return false;
    });
    const promptMask = shellStarted ? attachPromptMask(terminal) : undefined;
    if (shellStarted) {
      registerShellMarkerHandlers(terminal, hookNonceRef.current, {
        running: (running) => {
          promptMask?.setIdle(!running);
          runningRef.current(running);
        },
        command: (command) => { commandRef.current?.(command); },
        cwd: (cwd) => { cwdRef.current(cwd); },
      });
    }
    // One fit, once the attachment exists: fitting before it can do nothing useful, because the size
    // has nowhere to go until there is a process on the other end.
    const resize = () => {
      try { fit.fit(); } catch { /* not laid out yet */ }
      handleRef.current?.resize(terminal.cols, terminal.rows);
    };

    // The bridge the application's context menu reads to learn what a right-click landed on: a
    // terminal's selection is emulator state, so nothing else can tell it. Registering here is what
    // makes a native drag over the screen offer **Copy**.
    registerTerminalSelection(container, {
      hasSelection: () => selectedText() !== '',
      getSelection: selectedText,
      clear: clearSelections,
    });

    const observer = new ResizeObserver(() => {
      clearSelections();
      resize();
    });
    observer.observe(container);

    terminalRef.current = terminal;
    const placement = new ReplyPlacement();
    placementRef.current = placement;
    markersRef.current = createReplyMarkers();
    let disposed = false;
    const onAttached = (handle: PluginTerminal) => {
      if (disposed) { handle.detach(); return; }
      handleRef.current = handle;
      setAttachedPtyId(attachId);
      terminal.onData((data) => { handleRef.current?.write(data); });
      handle.onExit(() => { exitRef.current(attachId); });
      resize();
    };
    const attachment = attach(attachId, (data) => {
      placement.wrote();
      terminal.write(data);
    });
    if (attachment instanceof Promise) {
      void attachment.then(onAttached).catch(() => { /* The server refused a terminal not owned by this tab. */ });
    } else {
      onAttached(attachment);
    }

    return () => {
      disposed = true;
      setAttachedPtyId(null);
      releasePressFocus();
      reply.dispose();
      replyRef.current = null;
      observer.disconnect();
      handleRef.current?.detach();
      handleRef.current = null;
      terminalRef.current = null;
      unregisterTerminalSelection(container);
      promptMask?.dispose();
      app.dispose();
    };
  }, [ptyId, connectPtyId, containerRef]);

  const write = useCallback((data: string) => { handleRef.current?.write(data); }, []);
  const display = useCallback((data: string) => {
    placementRef.current.wrote();
    terminalRef.current?.write(data);
  }, []);
  const { displayReply, echoCommand } = useShellReplyWriters({
    terminalRef, placementRef, markersRef, replyIds, openLink, openConnection, label,
  });
  const view = useShellTerminalView(terminalRef, replyRef);
  return {
    write, display, displayReply, echoCommand, ...view,
    terminalReady: ptyId !== undefined && attachedPtyId === ptyId,
  };
}
