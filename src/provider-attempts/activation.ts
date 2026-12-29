import type { AttemptFailure, AttemptGuards, ReportDisabled } from './attempt-guards.js';
import type { ProviderCapability } from './contract.js';

type Manifest<Provider> = {
  id: string;
  apiVersion: number;
  activate: () => Promise<{ provider: Provider }>;
};

type ActivationOptions<Operation> = {
  apiVersion: number;
  operation: Operation;
  missingReason: string;
  guards: AttemptGuards;
  capability: ProviderCapability;
  reportDisabled?: ReportDisabled;
};

type LoadedProvider<Provider, Operation extends keyof Provider> = Provider & Required<Pick<Provider, Operation>>;

function hasOperation<Provider, Operation extends keyof Provider>(
  provider: Provider,
  operation: Operation,
): provider is LoadedProvider<Provider, Operation> {
  return typeof provider?.[operation] === 'function';
}

export async function activate<Provider, Operation extends keyof Provider>(
  manifest: Manifest<Provider>,
  options: ActivationOptions<Operation>,
): Promise<AttemptFailure | { kind: 'loaded'; provider: LoadedProvider<Provider, Operation> }> {
  const { apiVersion, operation, guards, capability, reportDisabled } = options;
  if (manifest.apiVersion !== apiVersion) {
    return guards.disable(manifest, `requires provider API ${String(manifest.apiVersion)}`, reportDisabled);
  }
  try {
    const { provider } = await manifest.activate();
    if (hasOperation(provider, operation)) return { kind: 'loaded', provider };
  } catch (error) {
    return guards.classifyActivationFailure(manifest, error, capability, reportDisabled);
  }
  if (capability.signal?.aborted === true) {
    return { kind: 'aborted', error: capability.signal.reason };
  }
  return guards.disable(manifest, options.missingReason, reportDisabled);
}
