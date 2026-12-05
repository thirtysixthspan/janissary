import { isRecord } from '../../value-guards.js';
import { requireString, stringValue } from './argument-checks.js';
import { refusedItem } from './refusal-shapes.js';
import { descriptorFor } from './operation-types.js';
import { resultDecoders } from './result-decoders.js';

function validEditorIdentity(value: unknown): boolean {
  return isRecord(value) && stringValue(value.authorizedRoot) && stringValue(value.sourceId);
}

function editorIdentity(value: unknown): { authorizedRoot: string; sourceId: string } {
  if (!isRecord(value)) throw new Error('Invalid remote filesystem operation arguments.');
  return {
    authorizedRoot: requireString(value.authorizedRoot),
    sourceId: requireString(value.sourceId),
  };
}

export const writeFileOperation = descriptorFor<'write-file'>()({
  valid: (args) => stringValue(args.path) && stringValue(args.content)
    && (args.expectedHash === undefined || stringValue(args.expectedHash))
    && (args.policy === undefined || args.policy === 'tool-text')
    && (args.editor === undefined || validEditorIdentity(args.editor)),
  decode: (args) => ({
    path: requireString(args.path), content: requireString(args.content),
    ...(args.expectedHash !== undefined && { expectedHash: requireString(args.expectedHash) }),
    ...(args.policy === 'tool-text' && { policy: 'tool-text' as const }),
    ...(args.editor !== undefined && { editor: editorIdentity(args.editor) }),
  }),
  paths: (args) => [args.path], refusal: refusedItem,
  decodeResult: resultDecoders['write-file'],
  run: (context, args) => context.filesystem.writeFile(
    context.root, args.path, Buffer.from(args.content, 'base64'), args.expectedHash, args.policy,
  ),
});
