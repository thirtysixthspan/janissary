// Session-scoped plugin state: which declarations were accepted, which modules have been loaded, and
// which plugins have been disabled. Load and call are individually guarded, so a throw, a rejection,
// a failed chunk fetch, or a budget overrun disables that one plugin and leaves the editor and every
// other plugin running.

import { errorFirstLine } from '@shared/error-text';
import type {
  BoundBinding, EditorPluginLoader, EditorPluginRequest, EditorPluginResult,
} from './api';
import { claimedByCore } from './chords';
import { editorPluginDeclarations, editorPluginLoaders, validateDeclarations } from './registry';
import { createDisabledPlugins, createLazyPluginLoader, guardPluginCall } from '@shared/plugins/guard';

const HANDLER_TIMEOUT_MS = 1000;

export type RunOutcome =
  | { status: 'ok'; result: EditorPluginResult | null }
  | { status: 'failed'; reason: string };

export type EditorPluginHost = {
  bindings(): readonly BoundBinding[];
  run(binding: BoundBinding, request: EditorPluginRequest): Promise<RunOutcome>;
  disable(plugin: string, reason: string): void;
  disabled(): readonly string[];
};

export type EditorPluginHostOptions = {
  declarations?: typeof editorPluginDeclarations;
  loaders?: Record<string, EditorPluginLoader>;
  timeoutMs?: number;
};

// `onDisabled` fires once per plugin, the first time it is disabled. The host deliberately knows
// nothing about how a failure is reported — the hook wires that to the notifications path.
export function createEditorPluginHost(
  onDisabled: (plugin: string, reason: string) => void,
  options: EditorPluginHostOptions = {},
): EditorPluginHost {
  const { accepted, rejections } = validateDeclarations(options.declarations ?? editorPluginDeclarations);
  const loaders: Record<string, EditorPluginLoader> = options.loaders ?? editorPluginLoaders;
  const timeoutMs = options.timeoutMs ?? HANDLER_TIMEOUT_MS;

  const pluginLoader = createLazyPluginLoader(loaders, (loaded) => {
    if (typeof loaded?.default !== 'function') throw new Error('exports no handler');
    return loaded.default;
  }, timeoutMs);
  const disabledPlugins = createDisabledPlugins((plugin, reason) => {
    pluginLoader.forget(plugin);
    onDisabled(plugin, reason);
  });

  const disable = (plugin: string, reason: string): void => {
    disabledPlugins.disable(plugin, reason);
  };

  for (const rejection of rejections) disable(rejection.id, rejection.reason);

  const table: BoundBinding[] = accepted.flatMap((declaration) =>
    declaration.bindings.map((binding) => ({ ...binding, plugin: declaration.id })));

  // A binding the core table already claims could never fire, so it is reported at construction
  // rather than left silently dead.
  for (const binding of table) {
    if (claimedByCore(binding.chord)) {
      disable(binding.plugin, `binding "${binding.command}" claims a chord the editor already uses`);
    }
  }

  return {
    bindings: () => table.filter((binding) => !disabledPlugins.has(binding.plugin)),
    disabled: () => disabledPlugins.disabled(),
    disable,
    run: async (binding, request) => {
      if (disabledPlugins.has(binding.plugin)) {
        return { status: 'failed', reason: disabledPlugins.reason(binding.plugin) ?? 'disabled' };
      }
      try {
        const handler = await pluginLoader.load(binding.plugin);
        const result = await guardPluginCall(() => handler(request), timeoutMs);
        return { status: 'ok', result: result ?? null };
      } catch (error) {
        const reason = errorFirstLine(error);
        disable(binding.plugin, reason);
        return { status: 'failed', reason };
      }
    },
  };
}
