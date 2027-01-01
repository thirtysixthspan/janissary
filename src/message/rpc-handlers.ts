import type { Controller } from '../controller.js';
import type { MaybePromise } from '../maybe-promise.js';
import type { ServerEvent } from '../protocol.js';

export type SocketSender = (event: ServerEvent) => void;

type HandlerParams<Call, Method> = Extract<Call, { method: Method }> extends { params: infer Params }
  ? Params
  : never;

type HandlerResult<Results, Method> = Method extends keyof Results ? Results[Method] : unknown;

export type RpcHandlers<Call extends { method: PropertyKey }, Results> = {
  [Method in Call['method']]: (
    controller: Controller,
    params: HandlerParams<Call, Method>,
    send: SocketSender,
  ) => MaybePromise<HandlerResult<Results, Method>>;
};
