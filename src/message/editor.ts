import type { RpcResults } from '../protocol.js';
import type { EditorRpcCall } from '../protocol/editor.js';
import { isEditorPluginFailedParams } from '../client-params/editor.js';
import type { RpcHandlers } from './rpc-handlers.js';

export const editorHandlers = {
  editorSync: (controller, params) => {
    controller.syncEditorBuffer(params.url, params.content);
  },
  resyncEditorTab: (controller, params) => {
    controller.resyncEditorTab(params.url);
  },
  renameEditorFile: (controller, params) => {
    controller.renameEditorFile(params.url, params.name);
  },
  commitEditorFile: (controller, params) => {
    controller.commitEditorFile(params.url, params.message);
  },
  editorPersonas: (controller) => ({ names: controller.editorPersonas() }),
  editorSuggest: (controller, params) => new Promise((resolve) => {
    controller.editorSuggest(params, resolve);
  }),
  saveFile: (controller, params) => controller.saveFile(params.url, params.content, params.expectedHash),
  editorPluginFailed: (controller, params) => {
    if (!isEditorPluginFailedParams(params)) throw new Error('Invalid editorPluginFailed params');
    controller.editorPluginFailed(params.url, params.plugin, params.reason);
  },
} satisfies RpcHandlers<EditorRpcCall, RpcResults>;
