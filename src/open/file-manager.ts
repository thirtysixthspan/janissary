import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { openerForExtension } from '../openers/index.js';
import type { OpenContext } from '../openers/types.js';
import type { OpenInvocation } from './types.js';
import { didOsOpen } from '../openers/os-open.js';
import { openInDefaultViewer } from '../openers/external-viewer.js';
import { openInEditor } from '../openers/editor.js';
import { resolveTabPath } from '../tab/resolve-path.js';
import { containedAbsolute } from '../path-containment.js';
import { expandGlob } from './glob.js';
import type { Managers } from '../managers.js';
import { runOpenCommand, pinnedOpenerRefusal } from './file-command.js';
import { getConfig } from '../config.js';
import { humanSize } from '../openers/size.js';
import { messageBus } from '../bus.js';
import { notify } from '../notifications/index.js';
import { isSyncedPath } from '../sync-path-match.js';
import { isLaunchDirOnPrimaryBranch, refreshLaunchDirBranch } from './launch-dir-branch.js';
import { currentBranchSync } from '../git/status.js';
import { refreshSyncedTabs } from '../editor/refresh-synced.js';

export type EditResult = { label: string };
export type OpenDispatch = EditResult | Promise<void> | undefined;

export class OpenFileManager {
  constructor(private managers: Managers) {}

  run(command: string, label: string, runId?: string, invocation?: OpenInvocation): Promise<void> {
    return this.runAs(command, command, label, undefined, runId, undefined, invocation);
  }

  // `requireOpener` pins dispatch to one opener by name. A tab plugin's declared command uses it so
  // `video notes.txt` reports a non-video file instead of quietly opening the text editor — the
  // command is a second route into that plugin's own opener, not a second route into the registry.
  runAs(
    parsedCommand: string, displayCommand: string, label: string, requireOpener?: string, runId?: string,
    registerTab?: (label: string) => void, invocation?: OpenInvocation,
  ): Promise<void> {
    return Promise.resolve(runOpenCommand(
      this.managers, parsedCommand, displayCommand, label,
      (c, l) => this.buildContext(c, l, runId, registerTab, invocation), (p, cwd) => expandGlob(p, cwd),
      (c, l, f, ext, ctx) => this.openOne(c, l, f, ext, ctx, requireOpener),
      requireOpener,
    ));
  }

  // The `edit <file>` command: resolve the target like `open` does, but bypass the opener
  // registry and hand the file straight to the editor — this is how markdown and extensionless
  // files (Makefile, .gitignore) get edited.
  //
  // An opener that declares it edits its own files is the one exception: `edit photo.png` reaches
  // the image plugin's own editing presentation. Resolution reads the registry only, so a plugin is
  // never activated just to find out whether it owns the verb. A `:line` suffix still parses, and
  // the presentation simply has no use for it — an image has no lines.
  edit(
    command: string, target: string, label: string, line?: number, runId?: string,
    registerTab?: (label: string) => void,
  ): EditResult | undefined {
    const result = this.editResolved(command, target, label, line, runId, registerTab);
    if (result instanceof Promise) {
      void result;
      return undefined;
    }
    return result;
  }

  async editForCommand(
    command: string, target: string, label: string, line?: number, runId?: string,
    registerTab?: (label: string) => void,
  ): Promise<EditResult | undefined> {
    return await this.editResolved(command, target, label, line, runId, registerTab);
  }

  editAsText(file: string, label: string): void {
    this.openTextFile(file, label, this.buildContext(`edit ${file}`, label));
  }

  // The one dispatch for an already-resolved literal path. The command bar reaches it after
  // parseOpen and expandGlob; the MCP file tools pass a resolved target, so neither route parses a
  // URL or expands a glob here. Missing-file refusal, opener selection and editor opening all live
  // here so the two callers cannot disagree about what a path means.
  openResolved(
    label: string, file: string, context: OpenContext,
    options: {
      external?: boolean; requireOpener?: string; line?: number;
      editorOnly?: boolean; refuseMissing?: boolean;
    },
  ): OpenDispatch {
    const editorOnly = options.editorOnly === true;
    if ((options.refuseMissing ?? !editorOnly) && !existsSync(file)) {
      context.note(`open: ${file}: no such file`);
      return undefined;
    }
    if (!editorOnly) {
      const dispatched = this.dispatchOpener(label, file, context, options);
      if (dispatched !== 'editor') return dispatched;
    }
    const editorLabel = openInEditor(file, context, options.line);
    return editorLabel === undefined ? undefined : { label: editorLabel };
  }

  // 'editor' means the target belongs to the plain-text editor, which the caller opens so the same
  // entry also serves `edit`. Anything else is a completed presentation or a refusal.
  private dispatchOpener(
    label: string, file: string, context: OpenContext,
    options: { external?: boolean; requireOpener?: string },
  ): OpenDispatch | 'editor' {
    const opener = openerForExtension(path.extname(file));
    if (!opener) {
      if (options.external === true && options.requireOpener === undefined) {
        openInDefaultViewer(file, context);
        return undefined;
      }
      notify(this.managers, 'open-unsupported', label, `No opener for "${path.extname(file) || '(none)'}" files.`);
      return undefined;
    }
    if (options.requireOpener !== undefined && opener.name !== options.requireOpener) {
      context.note(pinnedOpenerRefusal(options.requireOpener, file));
      return undefined;
    }
    if (options.external === true) return opener.external(file, context) ?? undefined;
    if (opener.name !== 'editor') return opener.inline(file, context) ?? undefined;
    return 'editor';
  }

  private editResolved(
    command: string, target: string, label: string, line?: number, runId?: string,
    registerTab?: (label: string) => void,
  ): EditResult | undefined | Promise<EditResult | undefined> {
    const file = resolveTabPath(this.managers, label, target);
    const context = this.buildContext(command, label, runId, registerTab);
    const opener = openerForExtension(path.extname(file));
    if (opener?.editsOwnFiles) return this.openPluginEdit(opener.name, file, context);
    return this.openTextFile(file, label, context, line);
  }

  private openTextFile(file: string, label: string, context: OpenContext, line?: number): EditResult | undefined {
    if (this.isSyncPath(file, label)) return this.openSynced(file, context, line);
    const opened = this.openResolved(label, file, context, { editorOnly: true, line });
    return opened !== undefined && !(opened instanceof Promise) ? opened : undefined;
  }

  private async openPluginEdit(pluginId: string, file: string, context: OpenContext): Promise<undefined> {
    await context.runPluginOpener(pluginId, 'edit', file);
    return undefined;
  }

  private note(text: string, command: string, label: string, invocation?: OpenInvocation): void {
    if (invocation?.invocationId) {
      this.managers.tab.appendForInvocation(label, { input: command, output: text }, invocation.invocationId);
    } else this.managers.tab.append(label, { input: command, output: text });
  }

  private buildContext(
    command: string, label: string, runId?: string, registerTab?: (label: string) => void,
    invocation?: OpenInvocation,
  ): OpenContext {
    const onTabCreated = registerTab ?? (runId
      ? (createdLabel: string) => this.managers.agent.trackCreatedTab(runId, createdLabel)
      : undefined);
    return {
      note: (text) => this.note(text, command, label, invocation),
      openEditorTab: (view) => this.managers.tab.openEditorTab(view, onTabCreated),
      registerFile: (absPath) => this.managers.tab.registerFile(absPath),
      openExternally: (absPath) => didOsOpen(absPath),
      runPluginOpener: (pluginId, presentation, file) => this.managers.plugins.runOpener(
        pluginId,
        presentation,
        file,
        { label, command, ...(runId && { runId }), ...(invocation?.invocationId && { invocationId: invocation.invocationId }) },
      ),
    };
  }

  private openOne(
    command: string, label: string, file: string, external: boolean, context: OpenContext,
    requireOpener?: string,
  ): void | Promise<void> {
    if (!existsSync(file)) { context.note(`open: ${file}: no such file`); return; }
    const opener = openerForExtension(path.extname(file));
    // A synced editor is the one path the shared dispatch does not own: its placeholder opens before
    // the workspace exists, so it stays here beside the command-bar resolution.
    if (!external && opener?.name === 'editor' && this.isSyncPath(file, label)) { this.openSynced(file, context); return; }
    const opened = this.openResolved(label, file, context, { external, requireOpener });
    return opened instanceof Promise ? opened : undefined;
  }

  // Whether `file` is a candidate for GitHub syncing at all — the sole gate for the entire feature
  // (see `src/git/sync.ts`); there is no UI toggle. Two conditions: `file`'s project-relative path is
  // config-listed, and the governing checkout is confirmably on its primary branch. The governing
  // checkout is the activating tab's own navigator root when that tree governs at all (see
  // `governingNavigator`) and has already loaded its git metadata — falling back to the launch dir's
  // cached pair for a shell tab's `edit`, a plugin opener, a navigator rooted
  // outside the launch dir, or one still loading its first metadata result; a
  // feature-branch (or unconfirmable) checkout answers "no", so the file opens as an ordinary
  // editor tab against the real file on disk. Both inputs are values resolved elsewhere — this
  // stays synchronous, never a git call made here.
  private isSyncPath(file: string, label: string): boolean {
    const launchDir = this.managers.tab.launchDir;
    if (!launchDir) return false;
    const relative = path.relative(launchDir, file).split(path.sep).join('/');
    if (!isSyncedPath(relative, getConfig().syncPaths)) return false;
    const navigatorPrimary = this.governingNavigator(label, launchDir)?.onPrimaryBranch(label);
    if (navigatorPrimary !== undefined) return navigatorPrimary;
    // Unawaited by design: this open is classified from whatever is already cached, and the refresh
    // is what makes the *next* one current. Concurrent opens share one resolution.
    void refreshLaunchDirBranch(launchDir);
    return isLaunchDirOnPrimaryBranch(launchDir) ?? false;
  }

  // The file navigator whose branch governs an activation from `label`, or `undefined` when none
  // does. A navigator governs only while its own root sits at or below the launch dir — the region
  // the path half of the gate was matched against, and therefore the only region where the tree's
  // branch is the branch the matched file belongs to. A tree rooted *above* the launch dir (`files
  // ~/dev` with the project at `~/dev/janissary`) lists files that do match the launch-dir-relative
  // sync paths while reporting a different repository's branch, or none at all; it falls back to the
  // launch dir's own cached pair, which is what a non-navigator open already uses.
  private governingNavigator(label: string, launchDir: string): Managers['fileNavigator'] | undefined {
    const root = this.managers.fileNavigator.rootOf(label);
    if (root === undefined) return undefined;
    return containedAbsolute(launchDir, root) ? this.managers.fileNavigator : undefined;
  }

  // Mirrors `HarnessManager.spawnTab`/`finishSpawn`'s immediate-placeholder-then-async-fill-in
  // pattern: the tab opens right away, targeting the file's eventual location inside the shared
  // sync workspace, showing `sync: 'provisioning'` until that workspace (and an initial pull) is
  // ready — at which point the real size/content become available and the tab is filled in.
  private openSynced(file: string, context: OpenContext, line?: number): EditResult | undefined {
    const relative = path.relative(this.managers.tab.launchDir, file).split(path.sep).join('/');
    const target = this.managers.gitSync.workspaceFilePath(relative);
    const label = context.openEditorTab({
      name: path.basename(target), path: target, size: 'unknown', url: context.registerFile(target), line, sync: 'provisioning',
    });
    void this.finishOpenSynced(target);
    return { label };
  }

  private async finishOpenSynced(target: string): Promise<void> {
    const result = await this.managers.gitSync.openSync();
    const tab = this.managers.tab.tabs.find((t) => t.editor?.path === target);
    if (!tab?.editor) return;
    if ('error' in result) {
      tab.editor = { ...tab.editor, sync: 'error' };
      messageBus.emit('state', { type: 'dirty' });
      return;
    }
    let size = 'unknown';
    try { size = humanSize(statSync(target).size); } catch { /* not yet created on disk */ }
    const branch = currentBranchSync(path.dirname(target));
    tab.editor = { ...tab.editor, size, sync: 'synced', branch };
    this.managers.editorWatch.watch(tab.label, target);
    // The pull that readied this file may have rewritten any other synced tab's file too.
    refreshSyncedTabs(this.managers);
    messageBus.emit('state', { type: 'dirty' });
  }

}
