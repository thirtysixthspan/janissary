import { requireString, stringValue } from './argument-checks.js';
import { refusedItem } from './refusal-shapes.js';
import { descriptorFor, type AnyOperationDescriptor } from './operation-types.js';
import { resultDecoders } from './result-decoders.js';

const destinationOnly = (args: Record<string, unknown>) => ({ destination: requireString(args.destination) });
const namedDestination = (args: { destination?: string }) => [args.destination ?? ''];

export const CREATE_OPERATIONS = {
  'create-file': descriptorFor<'create-file'>()({
    valid: (args) => stringValue(args.destination),
    decode: destinationOnly, paths: namedDestination,
    rootDestination: true, refusal: refusedItem,
    decodeResult: resultDecoders['create-file'],
    run: (context, args) => context.filesystem.createFile(context.root, args.destination),
  }),
  'create-directory': descriptorFor<'create-directory'>()({
    valid: (args) => stringValue(args.destination),
    decode: destinationOnly, paths: namedDestination,
    rootDestination: true, refusal: refusedItem,
    decodeResult: resultDecoders['create-directory'],
    run: (context, args) => context.filesystem.createDirectory(context.root, args.destination),
  }),
} as const satisfies Record<string, AnyOperationDescriptor>;
