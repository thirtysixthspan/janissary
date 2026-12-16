import { resolveDispatch } from './dispatch-resolution.js';
import { findCommand } from '../commands/index.js';
import { recordGlobalHistory } from '../global-history.js';
import type { Managers } from '../managers.js';
import { errorText } from '../error-text.js';
import { executeAndCapture } from '../capture/execute-and-capture.js';
import type { CommandInvocationContext } from '../commands/types.js';
import { childInvocationContext, createInvocationContext } from './invocation.js';
import { refuseDisabledCommand } from '../native-commands/dispatch-policy.js';

const DISPATCH_CAPTURE_LIMIT_MS = 30_000;

// A Hosts row dispatches `ssh <name>` through the captured path but owns no transcript, so its
// policy responses have to come back through the dispatch result rather than a log entry. Narrow
// the exemption to this one command from this one plugin; every other caller keeps transcript capture.
function fromHostsTab(managers: Managers, name: string, label: string): boolean {
  return name === 'ssh' && managers.tab.byLabel(label)?.plugin?.id === 'hosts';
}

export class CommandManager {
  constructor(private managers: Managers) {}

  dispatch(text: string): void {
    const trimmed = this.managers.tab.recordHistory(this.managers.tab.activeTab, text);
    if (trimmed) recordGlobalHistory(trimmed, this.managers.tab.cur().label);
    this.run(trimmed, this.managers.tab.cur().label, this.managers.tab.activeTab);
  }

  dispatchTo(label: string, text: string): void {
    const index = this.managers.tab.findIndex(label);
    if (index === -1) return;
    const trimmed = this.managers.tab.recordHistory(index, text);
    if (trimmed) recordGlobalHistory(trimmed, label);
    this.run(trimmed, label, index);
  }

  private run(input: string, label: string, index: number): void {
    const { resolution, refusal } = resolveDispatch(input, label, this.managers);
    if (refusal !== undefined) {
      this.managers.tab.append(label, { input, output: refusal });
      return;
    }
    switch (resolution.kind) {
      case 'empty': {
        return;
      }
      case 'output':
      case 'unknown': {
        this.managers.tab.append(label, { input, output: resolution.output, markdown: resolution.kind === 'output' });
        return;
      }
      case 'app': {
        void this.executeCommandWithContext(
          resolution.name, resolution.cmd, label, index, createInvocationContext(this.managers, label, input),
        );
        return;
      }
      default: {
        return resolution satisfies never;
      }
    }
  }

  // Offers one line to the ordinary dispatcher and answers whether the application claimed it, with
  // the output it added to the tab.
  //
  // Deliberately narrower than `run`: a resolution to the `shell` route or to nothing at all is not
  // an application command, so both report `false` and the caller decides what they mean. What counts
  // as claimed is a registry entry or a built-in that answers with output — the two kinds `run`
  // handles without a shell in the middle.
  //
  // The wait is bounded because nothing else bounds it: the plugin asking is not charged for the
  // command's runtime, so a command that never finishes would otherwise hold the caller forever.
  async dispatchLineWithOutput(
    label: string,
    input: string,
    captureLimitMs = DISPATCH_CAPTURE_LIMIT_MS,
  ): Promise<{ dispatched: boolean; output: string; coreResponse?: boolean; result?: unknown }> {
    return this.dispatchLine(label, input, captureLimitMs, createInvocationContext(this.managers, label, input));
  }

  async dispatchQueuedLine(
    label: string,
    input: string,
    systemSchedule?: CommandInvocationContext['systemSchedule'],
  ): Promise<{ dispatched: boolean; output: string; coreResponse?: boolean; result?: unknown }> {
    const invocation = createInvocationContext(this.managers, label, input);
    const withProvenance = systemSchedule
      ? Object.freeze({ ...invocation, systemSchedule: Object.freeze({ ...systemSchedule }) })
      : invocation;
    return this.dispatchLine(label, input, DISPATCH_CAPTURE_LIMIT_MS, withProvenance);
  }

  async dispatchLineInInvocation(
    label: string,
    input: string,
    parent: CommandInvocationContext,
    captureLimitMs = DISPATCH_CAPTURE_LIMIT_MS,
  ): Promise<{ dispatched: boolean; output: string; coreResponse?: boolean; result?: unknown }> {
    return this.dispatchLine(label, input, captureLimitMs, childInvocationContext(parent, input));
  }

  async dispatchNativeLine(
    label: string,
    input: string,
    invocation: CommandInvocationContext,
  ): Promise<{ dispatched: boolean; output: string; coreResponse?: boolean; result?: unknown }> {
    return this.dispatchLine(label, input, undefined, invocation);
  }

  private async dispatchLine(
    label: string,
    input: string,
    captureLimitMs: number | undefined,
    invocation: CommandInvocationContext,
  ): Promise<{ dispatched: boolean; output: string; coreResponse?: boolean; result?: unknown }> {
    const { resolution, refusal } = resolveDispatch(input, label, this.managers);
    if (refusal !== undefined) {
      if (!fromHostsTab(this.managers, resolution.kind === 'app' ? resolution.name : '', label)) {
        this.managers.tab.append(label, { input, output: refusal });
      }
      return { dispatched: true, output: refusal };
    }
    switch (resolution.kind) {
      case 'output': {
        this.managers.tab.append(label, { input, output: resolution.output, markdown: true });
        return { dispatched: true, output: resolution.output };
      }
      case 'empty':
      case 'unknown': {
        return { dispatched: false, output: '' };
      }
      case 'app': {
        break;
      }
      default: {
        return resolution satisfies never;
      }
    }
    if (resolution.name === 'shell' && resolution.cmd.startsWith('!')) {
      return { dispatched: false, output: '' };
    }

    const command = findCommand(resolution.name, resolution.cmd);
    if (command?.coreResponse) {
      const result = await this.executeCommandWithContext(
        resolution.name, resolution.cmd, label, this.managers.tab.findIndex(label), invocation,
      );
      return { dispatched: true, output: '', coreResponse: true, ...(result !== undefined && { result }) };
    }
    if (command?.structuredResult) {
      let execution: Promise<unknown> | undefined;
      const output = await executeAndCapture(label, async () => {
        execution = this.executeCommandWithContext(
          resolution.name, resolution.cmd, label, this.managers.tab.findIndex(label), invocation,
        );
        await execution;
      }, undefined, invocation.invocationId);
      const result = await execution;
      return { dispatched: true, output: output.join('\n'), ...(result !== undefined && { result }) };
    }

    let result: unknown;
    const output = await executeAndCapture(label, async () => {
      result = await this.executeCommandWithContext(
        resolution.name, resolution.cmd, label, this.managers.tab.findIndex(label), invocation,
      );
    }, captureLimitMs, invocation.invocationId);
    return result === undefined
      ? { dispatched: true, output: output.join('\n') }
      : { dispatched: true, output: '', result };
  }

  async executeCommand(name: string, command: string, label: string, index: number): Promise<unknown> {
    return this.executeCommandWithContext(name, command, label, index, createInvocationContext(this.managers, label));
  }

  private async executeCommandWithContext(
    name: string,
    command: string,
    label: string,
    index: number,
    invocation: CommandInvocationContext,
  ): Promise<unknown> {
    const hostsSsh = fromHostsTab(this.managers, name, label);
    const refusal = refuseDisabledCommand(this.managers, name, command, label);
    if (refusal !== undefined) {
      if (!hostsSsh) {
        this.managers.tab.appendForInvocation(label, { input: command, output: refusal }, invocation.invocationId);
      }
      return refusal;
    }
    const cmd = findCommand(name, command);
    if (!cmd) return undefined;
    if (cmd.available?.(label, this.managers) === false) {
      const output = `Command is unavailable in this tab: ${name}.`;
      if (!hostsSsh) {
        this.managers.tab.appendForInvocation(label, { input: command, output }, invocation.invocationId);
      }
      return output;
    }
    const existingTabs = new Set(this.managers.tab.tabs.map((tab) => tab.label));
    try {
      const result = await cmd.run(command, { label, index }, this.managers, invocation);
      this.trackRunTabs(invocation.runId, existingTabs);
      return result;
    } catch (error) {
      this.trackRunTabs(invocation.runId, existingTabs);
      const output = errorText(error);
      if (hostsSsh) return output;
      this.managers.tab.appendForInvocation(label, { input: command, output }, invocation.invocationId);
      return undefined;
    }
  }

  private trackRunTabs(runId: string, existingTabs: ReadonlySet<string>): void {
    if (!this.managers.agent?.runs.has(runId)) return;
    for (const tab of this.managers.tab.tabs) {
      if (!existingTabs.has(tab.label)) this.managers.agent.trackCreatedTab(runId, tab.label);
    }
  }
}
