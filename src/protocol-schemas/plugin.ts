import { z } from 'zod';

export const PLUGIN_SCHEMAS = {
  // The entries the default context menu should contribute for `selection`, in order — empty when
  // none. Resolving never activates a plugin — opening a menu is not a use of it.
  defaultMenuSelectionAction: z.object({ selection: z.string() }),
  // Run the entry the RPC above just offered. The server re-resolves the contributor, so the client
  // names nothing the server did not offer it. Fire-and-forget; the plugin's own tab is the result.
  runDefaultMenuSelectionAction: z.object({
    selection: z.string(),
    action: z.string(),
    // The tab whose body the selection is in; absent from older clients, which fall back to the
    // active tab.
    tab: z.string().optional(),
  }),
  pluginIntent: z.object({
    tab: z.string(),
    intent: z.string(),
    // `payload` is `unknown` by design — a plugin's intent body is the plugin's own contract — so
    // the check is that the key is present rather than what it holds.
    payload: z.unknown(),
  }),
  pluginFailed: z.object({ tab: z.string(), reason: z.string() }),
};
