// Plugin-domain wire types and RPCs, composed into the shared contract by ../protocol.ts.
import type { PLUGIN_SCHEMAS } from '../protocol-schemas/plugin.js';
import type { PLUGIN_RESULT_SCHEMAS } from '../protocol-schemas/plugin-results.js';
import type { RpcCalls, RpcResult } from '../protocol-schemas/rpc-types.js';

export type PluginTabView = {
  id: string;
  schemaVersion: number;
  payload: unknown;
  // The chords this plugin claimed in its declaration, carried with the tab rather than looked up on
  // the client: the claim is server-side data, and a client that kept its own copy would be a second
  // place for it to drift from the declaration that is actually enforced at activation.
  chords?: readonly string[];
  // Present when this plugin's declaration says its tabs host the application command bar, so the
  // client opens its shared pickers and queue popup over the tab without knowing which plugin it is.
  hostsCommandBar?: true;
  // This tab's asciicast recording, mirrored from the server's own record of it. Present only for a
  // plugin whose declaration asked for `recordsTerminal`, and only once the tab's terminal has
  // produced output — a recording exists from the first byte, not from the spawn.
  recording?: string;
  // Present when this tab's terminal will never be recorded because `logEnabled` is false.
  recordingOff?: true;
  // This tab's plain-text transcript, mirrored from the server's own record of it. Present only for a
  // plugin whose declaration asked for `recordsTerminal` while `logEnabled` is on, and only once
  // the transcript file has opened on the terminal's first output.
  transcript?: string;
};

// One entry a tab plugin contributes for a text selection, for the default context menu (see the
// `defaultMenuSelectionAction` RPC, which answers them in menu order). Deliberately the label alone:
// the `runDefaultMenuSelectionAction` RPC carries the same label back, so the client can only ever ask
// for an entry it was just offered. `shortcut` marks the one entry Cmd+I runs without opening the menu.
export type DefaultMenuEntry = RpcResult<typeof PLUGIN_RESULT_SCHEMAS, 'defaultMenuSelectionAction'>[number];
export type PluginRpcCall = RpcCalls<typeof PLUGIN_SCHEMAS>;
