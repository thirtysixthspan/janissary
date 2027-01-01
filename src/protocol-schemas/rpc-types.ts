import type { z } from 'zod';

// A domain's slice of `RpcCall`, read off its schema table so a request's type and its validator
// can't disagree.
export type RpcCalls<Schemas extends Record<string, z.ZodType>> = {
  [Method in keyof Schemas]: { method: Method; params: z.infer<Schemas[Method]> };
}[keyof Schemas];

// One method's params, for a named type that restates them or a literal union inside them.
export type RpcParams<Schemas extends Record<string, z.ZodType>, Method extends keyof Schemas> = z.infer<Schemas[Method]>;

// One method's result, keyed by a results table exactly as RpcParams is by a params table.
export type RpcResult<Schemas extends Record<string, z.ZodType>, Method extends keyof Schemas> = z.infer<Schemas[Method]>;
