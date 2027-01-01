import type { CompletionResult } from './completion/types.js';
import type { QuestionAnswer } from './questions.js';
import type { Sinks } from './controller/types.js';
import { complete as completeCommand } from './controller/completion.js';
import { wireControllerEvents } from './controller/events.js';
import { createManagers } from './controller/create-managers.js';
import { messageBus } from './bus.js';
import type { TabView } from './protocol.js';
import { MANAGER_DISPOSE_ORDER, type Managers } from './managers.js';
import type { AcpRef } from './protocol.js';
import type { LayoutSizes, OpenConnectionRecordParams } from './protocol/core-rpc.js';
import { buildStateEvent } from './state/event.js';
import { openTranscriptFileFor, openAcpTranscript } from './controller/transcript.js';
import { openConnectionRecord } from './controller/connection-records.js';
import { openRecordingFor } from './controller/recording.js';
import { openMemoryFor } from './controller/memory.js';
import { setClientLayout } from './client/layout.js';
import { createControllerAdapters, type ControllerMembers } from './controller/create-adapters.js';
import { refuseDisabledCommand } from './native-commands/dispatch-policy.js';

// The controller's own surface. The five adapter surfaces are attached by `createController` below
// rather than declared here, and `Controller` is the composition of the two.
export class ControllerCore {
  managers: Managers = {} as Managers;
  private shutdownPromise?: Promise<void>;

  get rootDir(): string { return this.projectDir ?? process.cwd(); }

  constructor(private sinks: Sinks, private projectDir?: string) {
    createManagers(this.managers, projectDir);
    wireControllerEvents(this.managers, this.sinks, (label) => this.tabView(label));
  }

  // What every launch does once the launch shell is open, before any client connects: attach every
  // parked remote session, each on its own. A refusing peer is marked ended, an unreachable host stays
  // detached with its failure on its row, and neither holds the rest up — which is why nothing here
  // is awaited.
  reattachSessions(): void {
    this.managers.sessions.restoreAll();
  }

  view(): TabView[] {
    return this.managers.tab.view(
      (l) => this.managers.connection.connectionsFor(l),
      (l) => this.managers.acp.label(l),
      (l) => this.managers.schedule.view(l),
    );
  }

  tabView(label: string): TabView | undefined {
    return this.managers.tab.tabView(
      label,
      (l) => this.managers.connection.connectionsFor(l),
      (l) => this.managers.acp.label(l),
      (l) => this.managers.schedule.view(l),
    );
  }

  stateEvent() { return buildStateEvent(this); }

  harnessLaunchView() { return this.managers.harness.harnessLaunchView(); }
  closeHarnessLaunch(): void { this.managers.harness.closeLaunchDialog(); }
  scheduleLaunchView() { return this.managers.schedule.scheduleLaunchView(); }
  closeScheduleLaunch(): void { this.managers.schedule.closeScheduleLaunch(); }

  // The metadata row's detach/attach control. One method behind two verbs, delegating to the same
  // manager methods the sessions tab's topic actions call — one implementation, two front doors.
  //
  // Answers whether the action ran. Both managers already know; discarding it left the control with
  // no outcome to clear its spinner on, so a refusal read as an operation still in progress forever.
  remoteSession(action: 'detach' | 'attach', label: string): boolean {
    if (action === 'detach') return this.managers.sessions.detach(label);
    return this.managers.sessions.attachTab(label);
  }

  answerQuestion(tab: string, id: string, answer: QuestionAnswer | null): void {
    if (this.managers.questions.answer(tab, id, answer)) return;
    const pending = this.managers.questions.pendingFor(tab);
    if (!pending || pending.id !== id) return;
    throw new Error('question not found');
  }

  // A stale id or step is refused by the manager, not by the wire: saving progress is a no-op there.
  updateQuestionDraft(tab: string, id: string, step: number, answers: Record<string, string | string[]>): void {
    this.managers.questions.updateDraft(tab, id, step, answers);
  }

  dispatch(text: string): void {
    this.managers.command.dispatch(text);
  }

  // The absolute path behind an `/open/<id>` ref, or undefined when not registered (drives the route).
  openFilePath(id: string): string | undefined {
    return this.managers.tab.openFilePath(id);
  }

  // Whether an `/open/<id>` ref belongs to a plain-text editor tab. Every route into that editor
  // opens an EditorView holding its registered url, so the tab records cover files the opener's
  // extension list cannot name — markdown, extensionless files, and harness references alike.
  openFileIsEditor(id: string): boolean {
    const reference = `/open/${id}`;
    return this.managers.tab.tabs.some((tab) => tab.editor?.url === reference);
  }

  openTranscriptFileFor(label: string): void { openTranscriptFileFor(this.managers, label); }
  openAcpTranscript(acpRef: AcpRef): void { openAcpTranscript(this.managers, acpRef); }
  openConnectionRecord(params: OpenConnectionRecordParams): void { openConnectionRecord(this.managers, params); }
  openRecordingFor(label: string): void { openRecordingFor(this.managers, label); }
  openMemoryFor(label: string): void { openMemoryFor(this.managers, label); }
  reportLayout(layout: LayoutSizes): void {
    setClientLayout(layout);
  }

  reportBlockedCommand(text: string, tab: string): void {
    if (!this.managers.tab.byLabel(tab)) return;
    refuseDisabledCommand(this.managers, text, text, tab);
  }

  // Tab-completion for the command line (reuses the shared `completeCommandLine`): filesystem
  // paths against the active tab's cwd, `connections close` targets,
  // and `browser` subcommands / window ids.
  complete(text: string, cursor: number): CompletionResult {
    return completeCommand(this.managers, text, cursor);
  }

  shutdown(): Promise<void> {
    if (this.shutdownPromise) return this.shutdownPromise;
    const failures: unknown[] = [];
    const disposeFrom = (start: number): void | Promise<void> => {
      for (let index = start; index < MANAGER_DISPOSE_ORDER.length; index += 1) {
        let result: void | Promise<void>;
        try { result = this.managers[MANAGER_DISPOSE_ORDER[index]].dispose?.(); } catch (error) {
          failures.push(error);
          continue;
        }
        if (result && typeof result.then === 'function') {
          return (async () => {
            try { await result; } catch (error) { failures.push(error); }
            await disposeFrom(index + 1);
          })();
        }
      }
      messageBus.clear();
      if (failures.length > 0) throw new AggregateError(failures, 'Controller shutdown failed.');
    };
    try {
      const result = disposeFrom(0);
      this.shutdownPromise = result ? Promise.resolve(result) : Promise.resolve();
    } catch (error) {
      this.shutdownPromise = Promise.reject(error);
    }
    return this.shutdownPromise;
  }
}

export type Controller = ControllerCore & ControllerMembers;

// `Object.assign` types the result as the intersection, so the adapter record reaching the instance
// is checked rather than asserted. The scheduler starts last, once the surface is complete.
export function createController(sinks: Sinks, projectDir?: string): Controller {
  const core = new ControllerCore(sinks, projectDir);
  const controller = Object.assign(core, createControllerAdapters(core.managers));
  return controller;
}
