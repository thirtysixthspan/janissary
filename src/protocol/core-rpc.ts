// Client -> server requests that belong to no single feature domain: tab lifecycle and ordering,
// the command queue, PTY streams, dialogs, and transcript openers. Composed into the shared
// `RpcCall` union by ../protocol.ts.
import type { CORE_SCHEMAS } from '../protocol-schemas/core-rpc.js';
import type { RpcCalls, RpcParams } from '../protocol-schemas/rpc-types.js';

// A popup row's opener: either a durable record id, or the ACP session the requesting tab currently
// owns. `tab` is the popup-owning tab, which the server binds the request to rather than trusting it
// as a target of its own.
export type OpenConnectionRecordParams = RpcParams<typeof CORE_SCHEMAS, 'openConnectionRecord'>;

// The client's current layout, as `reportLayout` carries it.
export type LayoutSizes = RpcParams<typeof CORE_SCHEMAS, 'reportLayout'>;

// Tab creation/closing flow through `command` (`agent`, `close`); `setActiveTab`/`moveTab` are
// pure-UI shortcuts.
export type CoreRpcCall = RpcCalls<typeof CORE_SCHEMAS>;
