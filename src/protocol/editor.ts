// Editor-domain wire types and RPCs, composed into the shared contract by ../protocol.ts.
import type { EDITOR_SCHEMAS } from '../protocol-schemas/editor.js';
import type { EDITOR_RESULT_SCHEMAS } from '../protocol-schemas/editor-results.js';
import type { RpcCalls, RpcResult } from '../protocol-schemas/rpc-types.js';

// One proposed edit from an in-editor persona-suggestion query (see the `editorSuggest` RPC): the
// exact existing text to replace (empty means append at the end of the file) and its replacement
// (empty means delete the anchor text with nothing).
export type SuggestHunk = RpcResult<typeof EDITOR_RESULT_SCHEMAS, 'editorSuggest'>['hunks'][number];

export type EditorRpcCall = RpcCalls<typeof EDITOR_SCHEMAS>;
