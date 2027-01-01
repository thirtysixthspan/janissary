// The per-method params decoders for the websocket ingress boundary, assembled from the domains
// `../protocol.ts` composes `RpcCall` from. Each domain table comes from the Zod schemas in
// `../protocol-schemas/`, so every declared field is checked before dispatch.
import type { ClientMessage } from '../protocol.js';
import { isRecord, type ParamsDecoder } from './guards.js';
import { CORE_PARAMS } from './core.js';
import { FILE_NAVIGATOR_PARAMS } from './file-navigator.js';
import { EDITOR_PARAMS } from './editor.js';
import { MONITOR_PARAMS } from './monitor.js';
import { SCHEDULE_PARAMS } from './schedule.js';
import { PLUGIN_PARAMS } from './plugin.js';
import { SESSION_PARAMS } from './sessions.js';

// The union comes from the schema tables rather than from this spread, so this `satisfies` still
// has something to check: a whole domain left out of the spread stops compiling here.
export const CLIENT_PARAMS_DECODERS = {
  ...CORE_PARAMS,
  ...FILE_NAVIGATOR_PARAMS,
  ...EDITOR_PARAMS,
  ...MONITOR_PARAMS,
  ...SCHEDULE_PARAMS,
  ...PLUGIN_PARAMS,
  ...SESSION_PARAMS,
} satisfies Record<ClientMessage['method'], ParamsDecoder>;

// Takes `unknown` rather than `Record<string, unknown>` so the caller does not have to cast
// `ClientMessage['params']` — the union of every method's params type — down to a record.
export function clientParamsValid(method: ClientMessage['method'], params: unknown): boolean {
  return isRecord(params) && CLIENT_PARAMS_DECODERS[method](params);
}
