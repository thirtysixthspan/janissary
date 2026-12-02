import { existsSync } from 'node:fs';
import { memoryStorePath } from './directory.js';
import { validateMemoryArgs } from './validate.js';

export type MemoryOpenTarget = { path: string } | { error: string };

// Checks the id shape first, then that the store file exists. The store-id refusal text belongs to the request
// validator, so a `get` request for record 1 is checked and only its id can be refused.
export function memoryOpenTarget(id: string): MemoryOpenTarget {
  const checked = validateMemoryArgs({ memory: id, action: 'get', id: 1 });
  if ('error' in checked) return { error: checked.error };
  const filePath = memoryStorePath(id);
  if (!existsSync(filePath)) return { error: `No memory store "${id}".` };
  return { path: filePath };
}
