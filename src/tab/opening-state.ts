import type { Tab, EditorView, FileNavigatorView } from './types.js';
import type {
  TabPluginPayload, TabPluginResources, TabPluginTabUpdate,
  TabPluginTerminal, TabPluginTerminalOptions,
} from '../plugins/api.js';
import type { Managers } from '../managers.js';
import { TabQueueState } from './queue-state.js';
import * as tabOpeners from './openers.js';
import { openEditorTab } from './open-editor-tab.js';
import type { TabGroup } from './groups.js';

export abstract class TabOpeningState extends TabQueueState {
  abstract tabs: Tab[];
  abstract activeTab: number;
  abstract setActiveTab(index: number): void;
  abstract applyOpenResult(result: { tabs: Tab[]; activeTab: number }): void;
  abstract registerFile(path: string): string;
  abstract get openFiles(): Map<string, string>;
  abstract spawnTerminal(options: TabPluginTerminalOptions): TabPluginTerminal;
  abstract spawnRemoteTerminal(label: string, options: TabPluginTerminalOptions, recordedPtyId?: string): TabPluginTerminal;
  abstract remoteWorkspaceOf(label: string): { dir: string; offline: boolean } | undefined;
  abstract adoptTerminal(ptyId: string, label: string): void;
abstract recordTerminal(ptyId: string, label: string, pluginId: string): void;
  abstract killTerminal(ptyId: string): void;

  protected constructor(protected managers: Managers) {
    super();
  }

  retainWorkspace(directory: string): void {
    this.managers.workspace.retain(directory);
  }

  recordsTerminals(pluginId: string): boolean {
    return this.managers.plugins.declarations
      .find((declaration) => declaration.id === pluginId)?.recordsTerminal === true;
  }

  openPluginTab(
    pluginId: string, labelPrefix: string, instanceKey: string, schemaVersion: number,
    sourceLabel: string, factory: (resources: TabPluginResources) => TabPluginPayload,
    // `true` names the tab from the agent pool, `false` from the plugin's label prefix, and a preset
    // names it outright (the launch shell, or a host-owned launch that resolved its name already).
    naming: boolean | tabOpeners.PluginTabPreset = false,
  ): void {
    const agentNamed = naming === true;
    const preset = typeof naming === 'object' ? naming : undefined;
    tabOpeners.openPluginTab(
      this, pluginId, labelPrefix, instanceKey, schemaVersion, sourceLabel, factory, agentNamed,
      agentNamed ? this.managers.sessions.view() : [], preset,
    );
  }


  updatePluginTab(
    pluginId: string, instanceKey: string,
    factory: (resources: TabPluginResources) => TabPluginTabUpdate,
  ): void {
    tabOpeners.updatePluginTab(this, pluginId, instanceKey, factory);
  }

  openEditorTab(view: EditorView, onCreated?: (label: string) => void, group?: TabGroup): string {
    const target = group === undefined ? this : {
      tabs: this.tabs,
      activeTab: this.activeTab,
      openFiles: this.openFiles,
      setActiveTab: (index: number) => this.setActiveTab(index),
      applyOpenResult: (result: { tabs: Tab[]; activeTab: number }) => this.applyOpenResult(result),
      groupOverride: group,
    };
    return openEditorTab(
      target, view, (label, path) => this.managers.editorWatch.watch(label, path), onCreated,
    );
  }

  openFilesTab(view: FileNavigatorView): void {
    tabOpeners.openFilesTab(this, view);
  }

  openNotificationsTab(): void {
    tabOpeners.openNotificationsTab(this);
  }
}
