import type { z } from 'zod';

// The decoder type for the websocket ingress boundary, the counterpart to the
// `../remote/frame/decode-*.ts` decoders. A decoder answers one question — "is every field the
// dispatcher will read of its declared type" — and its checks come from the Zod schemas in
// `../protocol-schemas/`. An extra key the client happens to send is accepted: the dispatcher never
// reads a key it does not know, and refusing one would only stop a client a version ahead from
// talking at all.
export type ParamsDecoder = (params: Record<string, unknown>) => boolean;

// This module remains the existing import path for websocket parameter decoders.
// eslint-disable-next-line no-restricted-syntax -- preserve that public import path with the shared guard
export { isRecord } from '../value-guards.js';

// One decoder per schema, under the schema's own method name. Each domain's `RpcCall` union is
// derived from its table, so a method left out of a table drops out of the union too. Nothing here
// catches that: a build fails only where something else still names the method, such as one of
// the per-domain handler maps in `src/message/` or a caller.
// `.validate()` answers with a boolean, so no parsed copy of the params ever leaves here.
export function schemaDecoders<Schemas extends Record<string, z.ZodType>>(
  schemas: Schemas,
): Record<keyof Schemas, ParamsDecoder> {
  return Object.fromEntries(
    Object.entries(schemas).map(([method, schema]): [string, ParamsDecoder] => [
      method,
      (params) => schema.validate(params),
    ]),
  ) as Record<keyof Schemas, ParamsDecoder>;
}
