import type { Managers } from '../../managers.js';
import type { TabPluginActivation, TabPluginLoaders } from '../api/index.js';
import { reportPluginFailure, type PluginFailureOrigin } from '../failure.js';
import type { PluginRecord } from '../status.js';
import { startPluginActivation } from '../start-activation.js';

export type PluginActivationPort = {
  managers: Managers;
  loaders: TabPluginLoaders;
  activationTimeoutMs: number;
  isLive(): boolean;
  disable(record: PluginRecord, error: unknown, origin: PluginFailureOrigin): string;
};

export async function ensurePluginActive(
  port: PluginActivationPort,
  record: PluginRecord,
  origin: PluginFailureOrigin,
): Promise<TabPluginActivation | undefined> {
  if (record.state === 'disabled') {
    reportPluginFailure(port.managers, record.declaration.id, record.reason, origin);
    return undefined;
  }
  if (record.activation) return record.activation;
  record.activating ??= startActivation(port, record, origin);
  return record.activating;
}

async function startActivation(
  port: PluginActivationPort,
  record: PluginRecord,
  origin: PluginFailureOrigin,
): Promise<TabPluginActivation | undefined> {
  try {
    return await startPluginActivation(
      record,
      port.loaders,
      origin,
      port.activationTimeoutMs,
      () => port.isLive(),
      (candidate, error, failureOrigin) => port.disable(candidate, error, failureOrigin),
    );
  } finally {
    record.activating = undefined;
  }
}
