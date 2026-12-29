import type { SpawnTabOptions } from '../../harness/spawn-options.js';

export const harnessOptionKeys = ['model', 'effort', 'role'] as const;
export const launchFlagKeys = ['autoApprove', 'autoResume', 'browser', 'mcp', 'memory'] as const;
const tabOptionKeys = [...harnessOptionKeys, ...launchFlagKeys, 'keepAlive'] as const;
export const childOptionKeys = [...tabOptionKeys, 'directory'] as const;

type ChildOptions = Partial<Pick<SpawnTabOptions, typeof tabOptionKeys[number]>> & {
  directory?: string;
};

export type ChildDescriptor = ChildOptions & {
  title: string;
  harness: string;
  caller: string;
};

export function replaceChildOptions<Key extends keyof ChildOptions>(
  target: Pick<ChildOptions, Key>, source: ChildOptions, keys: readonly Key[],
): void {
  for (const key of keys) {
    const value = source[key];
    if (value === undefined) delete target[key];
    else target[key] = value;
  }
}

export function childOptionFields(source: ChildOptions): ChildOptions {
  const fields: ChildOptions = {};
  replaceChildOptions(fields, source, childOptionKeys);
  return fields;
}
