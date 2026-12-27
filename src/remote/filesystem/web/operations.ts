import type { AnyOperationDescriptor } from '../operation-types.js';
import { webSearchOperation } from './search-operation.js';
import { webFetchOperation } from './fetch-operation.js';

// Path-free web operations, spread into `READ_OPERATIONS`. None can express a refusal in its result,
// so none names one.
export const WEB_OPERATIONS = {
  'web-search': webSearchOperation,
  'web-fetch': webFetchOperation,
} as const satisfies Record<string, AnyOperationDescriptor>;
