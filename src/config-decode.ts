import type { Config, NotificationConfig } from './config.js';
import { isRecord } from './value-guards.js';
import type { AlertSound, NotificationAlert } from './notifications/alert-defaults.js';
import type { NotificationEventType } from './notifications/index.js';

function strings(value: unknown, fallback: readonly string[]): string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string')
    ? [...value]
    : [...fallback];
}

function numberValue(value: unknown, fallback: number): number {
  return typeof value === 'number' ? value : fallback;
}

function volumeValue(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1 ? value : fallback;
}

// For a setting that is a count rather than a threshold: `numberValue` would happily pass `0`, a
// negative, and a fraction through, and each of those is nonsense for "how many entries to keep".
// A well-typed but meaningless number is this decoder's job, not the consumer's.
function positiveIntegerValue(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

// Unlike `positiveIntegerValue`, `0` is meaningful here: it means keep nothing from earlier runs.
function nonNegativeIntegerValue(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

// A hand-edited TCP port is meaningful only as a whole number in 1..65535. Anything else is absent
// rather than a fallback, so the port persisted by the MCP manager applies.
function portValue(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 65_535
    ? value
    : undefined;
}

// A hand-edited demo repository is meaningful only as exactly one `owner/name`, each part made of
// letters, digits, `.`, `_` or `-`. Anything else is absent, exactly like a missing setting.
function repositoryValue(value: unknown): string | undefined {
  if (!isRecord(value) || typeof value.repository !== 'string') return undefined;
  return /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(value.repository) ? value.repository : undefined;
}

function stringValue(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function booleanValue(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function alertSound(value: unknown, fallback: AlertSound): AlertSound {
  const sounds: AlertSound[] = ['success', 'warning', 'error', 'none'];
  return sounds.includes(value as AlertSound) ? value as AlertSound : fallback;
}

function stringMap(value: unknown, fallback: Readonly<Record<string, string>>): Record<string, string> {
  if (!isRecord(value) || Object.values(value).some((entry) => typeof entry !== 'string')) {
    return { ...fallback };
  }
  return value as Record<string, string>;
}

// Keeps every entry whose value is an object and drops the rest, so one malformed plugin entry costs
// that plugin its remembered settings without discarding anyone else's.
function settingsMap(value: unknown): Record<string, Record<string, unknown>> {
  if (!isRecord(value)) return {};
  const entries = Object.entries(value)
    .filter((entry): entry is [string, Record<string, unknown>] => isRecord(entry[1]));
  return Object.fromEntries(entries);
}

export function decodeNotificationConfig(value: unknown, fallback: NotificationConfig): NotificationConfig {
  const record = isRecord(value) ? value : {};
  const events = isRecord(record.events) ? record.events : {};
  return {
    events: {
      stateChange: booleanValue(events.stateChange, fallback.events.stateChange),
      scheduleFire: booleanValue(events.scheduleFire, fallback.events.scheduleFire),
      agentStart: booleanValue(events.agentStart, fallback.events.agentStart),
      rateLimited: booleanValue(events.rateLimited, fallback.events.rateLimited),
      commandDisabled: booleanValue(events.commandDisabled, fallback.events.commandDisabled),
      systemScheduleFire: booleanValue(events.systemScheduleFire, fallback.events.systemScheduleFire),
      modelsRefresh: booleanValue(events.modelsRefresh, fallback.events.modelsRefresh),
    },
    alerts: Object.fromEntries(Object.entries(fallback.alerts).map(([event, defaultAlert]) => {
      const entry = isRecord(record.alerts) && isRecord(record.alerts[event]) ? record.alerts[event] : {};
      return [event, {
        desktop: booleanValue(entry.desktop, defaultAlert.desktop),
        sound: alertSound(entry.sound, defaultAlert.sound),
      }];
    })) as Record<NotificationEventType, NotificationAlert>,
  };
}

// Works on the standalone notification-config file, whose top level is the NotificationConfig
// itself rather than a `notifications` key inside config.json.
export function backfillNotificationAlerts(
  value: unknown,
  defaults: NotificationConfig,
): Record<string, unknown> | undefined {
  const raw = isRecord(value) ? value : undefined;
  if (!raw) return { ...defaults };
  const rawAlerts = isRecord(raw.alerts) ? raw.alerts : undefined;
  if (!rawAlerts) return { ...raw, alerts: defaults.alerts };
  const missing = Object.keys(defaults.alerts).filter((event) => !Object.hasOwn(rawAlerts, event));
  if (missing.length === 0) return;
  return {
    ...raw,
    alerts: {
      ...rawAlerts,
      ...Object.fromEntries(missing.map((event) => [event, defaults.alerts[event as NotificationEventType]])),
    },
  };
}

const BACKFILLED_KEYS = ['maxToolTurns', 'logEnabled', 'logRetentionInDays'] as const;

export function backfillMissingKeys(parsed: unknown, defaults: Config): Record<string, unknown> | undefined {
  const raw = configRecord(parsed);
  if (!raw) return;
  const missing = BACKFILLED_KEYS.filter((key) => !Object.hasOwn(raw, key));
  if (missing.length === 0) return;
  const additions = Object.fromEntries(missing.map((key): [string, unknown] => [key, defaults[key]]));
  return { ...raw, ...additions };
}

export function decodeConfig(value: unknown, defaults: Config): Config {
  const record = isRecord(value) ? value : {};
  const mcpPort = portValue(record.mcpPort);
  const repository = repositoryValue(record.demos);
  return {
    transcriptMaxLines: numberValue(record.transcriptMaxLines, defaults.transcriptMaxLines),
    maxToolTurns: positiveIntegerValue(record.maxToolTurns, defaults.maxToolTurns),
    tabNameMaxLength: numberValue(record.tabNameMaxLength, defaults.tabNameMaxLength),
    activeTabNameMaxLength: numberValue(record.activeTabNameMaxLength, defaults.activeTabNameMaxLength),
    clipboardHistoryMaxEntries: positiveIntegerValue(record.clipboardHistoryMaxEntries, defaults.clipboardHistoryMaxEntries),
    sandboxWorkspaces: booleanValue(record.sandboxWorkspaces, defaults.sandboxWorkspaces),
    logEnabled: booleanValue(record.logEnabled, defaults.logEnabled),
    logRetentionInDays: nonNegativeIntegerValue(record.logRetentionInDays, defaults.logRetentionInDays),
    syntaxTheme: stringValue(record.syntaxTheme, defaults.syntaxTheme),
    theme: stringValue(record.theme, defaults.theme),
    osNotifications: booleanValue(record.osNotifications, defaults.osNotifications),
    terminalBell: booleanValue(record.terminalBell, defaults.terminalBell),
    terminalBellVolumeSuccess: volumeValue(record.terminalBellVolumeSuccess, defaults.terminalBellVolumeSuccess),
    terminalBellVolumeWarning: volumeValue(record.terminalBellVolumeWarning, defaults.terminalBellVolumeWarning),
    terminalBellVolumeError: volumeValue(record.terminalBellVolumeError, defaults.terminalBellVolumeError),
    syncPaths: strings(record.syncPaths, defaults.syncPaths),
    externalViewers: stringMap(record.externalViewers, defaults.externalViewers),
    pluginSettings: settingsMap(record.pluginSettings),
    ...(mcpPort !== undefined && { mcpPort }),
    ...(repository !== undefined && { demos: { repository } }),
  };
}

export function configRecord(value: unknown): Record<string, unknown> | undefined {
  return isRecord(value) ? value : undefined;
}
