import { errorText } from '../error-text.js';
import {
  admitLaunch,
  invalidLaunch,
  type NormalizedLaunch,
  type RoleResolution,
} from '../harness/delegation/admission.js';
import { createDelivery, firstPrompt } from '../harness/delegation/delivery.js';
import type { RunRecord } from '../harness/delegation/run-record.js';
import { parseRolesListing, relayedRolesSource } from '../mcp/roles-resource.js';
import type { ToolExecutor } from '../mcp/tools.js';
import type { RoleEntry } from '../plugins/roles/shared.js';

export const ROLES_NOT_CONNECTED = 'Janissary is not connected.';

const MALFORMED_MESSAGE = 'Roles listing is malformed.';

// The relay resolution ahead of admission: a snapshot or an admission refusal for an unknown or
// empty role, or a relay failure the launch refuses as `invalid_state` before the run service is
// entered. `lastKnown` is never consulted, so a lost link never resolves from a stale listing.
export type RemoteRoleResolution =
  | Readonly<{ outcome: 'resolved'; resolution: RoleResolution }>
  | Readonly<{ outcome: 'failure'; reason: string }>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function singleLineReason(error: unknown): string {
  const line = errorText(error).trim().split(/\r?\n/).map((part) => part.trim()).filter(Boolean).join(' ');
  return line === '' ? MALFORMED_MESSAGE : line;
}

function validatedEntries(value: unknown): RoleEntry[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const entries: RoleEntry[] = [];
  for (const item of value) {
    if (!isRecord(item)) return undefined;
    const { harness, model, effort } = item;
    if (typeof harness !== 'string' || harness.trim() === '') return undefined;
    if (typeof model !== 'string' || model.trim() === '') return undefined;
    if (effort !== undefined && typeof effort !== 'string') return undefined;
    entries.push({ harness, model, ...(effort !== undefined && { effort }) });
  }
  return entries;
}

export async function resolveRemoteRole(
  relay: ToolExecutor | undefined,
  role: string,
  signal: AbortSignal,
): Promise<RemoteRoleResolution> {
  if (relay === undefined) return { outcome: 'failure', reason: ROLES_NOT_CONNECTED };
  let text: string;
  try {
    text = await relayedRolesSource(relay).read(signal);
  } catch (error) {
    return { outcome: 'failure', reason: singleLineReason(error) };
  }
  let roles: ReturnType<typeof parseRolesListing>;
  try {
    roles = parseRolesListing(text);
  } catch (error) {
    return { outcome: 'failure', reason: singleLineReason(error) };
  }
  const wanted = role.trim().toLowerCase();
  const matched = roles.find((candidate) => candidate.name.trim().toLowerCase() === wanted);
  if (matched === undefined) {
    return { outcome: 'resolved', resolution: invalidLaunch(`Unknown role "${role.trim()}".`) };
  }
  const entries = validatedEntries(matched.models);
  if (entries === undefined) return { outcome: 'failure', reason: MALFORMED_MESSAGE };
  if (entries.length === 0) {
    return { outcome: 'resolved', resolution: invalidLaunch(`Role "${matched.name}" lists no models.`) };
  }
  return { outcome: 'resolved', resolution: { name: matched.name, entries } };
}

// One entry's far admission on this host: the existing admission over the entry's explicit launch
// against the far catalog copy, with the refusal's reason as the attempt's ledger error.
export function remoteEntryAdmissionRefusal(
  launch: NormalizedLaunch,
  isKnownModel: ((harness: string, model: string) => boolean) | undefined,
): string | undefined {
  const outcome = admitLaunch(launch, isKnownModel === undefined ? undefined : { isKnownModel });
  return 'refusal' in outcome ? (outcome.refusal.reason ?? outcome.refusal.message) : undefined;
}

// The advance boundary's queue rebuild, exactly as the local walk does it: a fresh first prompt
// ahead of every follow-up queued meanwhile, dropping the still-queued original first prompt when
// this attempt never shifted it for typing.
export function requeueRemoteRoleFirstPrompt(record: RunRecord, firstPromptShifted: boolean): void {
  const retained = record.retainedLaunch;
  if (retained === undefined) return;
  const followUps = [...(record.delivery?.prompts ?? [])];
  if (!firstPromptShifted
    && followUps[0] === firstPrompt(record.runId, retained.command, retained.context)) {
    followUps.shift();
  }
  record.delivery = createDelivery(record.runId, retained.command, retained.context);
  record.delivery.prompts.push(...followUps);
}
