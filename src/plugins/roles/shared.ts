export const ROLES_PAYLOAD_SCHEMA_VERSION = 4;

export const NATIVE_ACP_COMMANDS = [
  'db sqlite create',
  'db sqlite delete',
  'db sqlite query',
  'db sqlite list',
  'browser goto',
  'browser content',
  'browser eval',
  'question ask',
  'question approve',
  'question choose',
  'question pick',
  'question batch',
  'file read',
  'file glob',
  'file grep',
  'file write',
  'file edit',
  'file patch',
  'file list',
  'file stat',
  'file exists',
  'file head',
  'file tail',
  'web search',
  'web fetch',
  'tts text',
  'tts file',
  'roles list',
  'subagent',
  'tab',
  'memory record',
  'memory search',
  'memory export',
  'memory get',
  'memory update',
  'memory remove',
  'memory list',
  'notify',
] as const;

// One harness/model/effort choice inside a role. `effort` is absent for the default (no effort
// stored); any other value is passed through verbatim, the way `harness --effort` is.
export type RoleEntry = { harness: string; model: string; effort?: string; missing?: boolean };

// A role as the tab shows it: the name is the file's key, the description is the guidance a human
// or an AI task reads, and the entries are the ordered choices the role maps to.
export type Role = { name: string; description: string; entries: RoleEntry[]; commands: string[] };

// Which roles file the tab is editing: the project's own, the user's home one, or neither — the
// default set, shown only when a file exists but nothing in it decodes.
export type RolesSource = 'home' | 'project' | 'default';

// The launch vocabulary the host publishes: every harness's known models and the effort levels a
// surface may offer.
export type LaunchCatalog = { models: Record<string, string[]>; efforts: string[] };

export type CommandRestriction = 'application-wide' | 'agents';

export type RolesPayload = {
  roles: Role[];
  nativeCommands: string[];
  commandRestrictions: Record<string, CommandRestriction>;
  source: RolesSource;
  path: string;
  problem?: string;
  catalog: LaunchCatalog;
};

export type AddRoleIntent = { name: string };
export type RenameRoleIntent = { name: string; next: string };
export type DescribeRoleIntent = { name: string; description: string; expected: string };
export type DeleteRoleIntent = { name: string };
export type MoveRoleIntent = { name: string; to: number };
export type AddEntryIntent = { role: string; entry: RoleEntry };
export type EntryPrecondition = { role: string; expected: RoleEntry[] };
export type SetEntryEffortIntent = EntryPrecondition & { index: number; effort: string | null };
export type RemoveEntryIntent = EntryPrecondition & { index: number };
export type MoveEntryIntent = EntryPrecondition & { from: number; to: number };
export type AddCommandIntent = { role: string; command: string };
export type RemoveCommandIntent = { role: string; command: string };

// Hand-written rather than imported, per the plugin architecture's rule that a shared contract stays
// import-free: the client reaches this module through `@shared/plugins/roles/shared`, so any import
// here is a runtime dependency from a browser chunk into a server module.
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isIndex(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isRolesSource(value: unknown): value is RolesSource {
  return typeof value === 'string'
    && (['home', 'project', 'default'] as readonly string[]).includes(value);
}

function isEntry(value: unknown): value is RoleEntry {
  return isRecord(value)
    && typeof value.harness === 'string' && value.harness.length > 0
    && typeof value.model === 'string' && value.model.length > 0
    && (value.effort === undefined || typeof value.effort === 'string')
    && (value.missing === undefined || typeof value.missing === 'boolean');
}

function isEntryPrecondition(value: Record<string, unknown>): boolean {
  return isName(value.role)
    && Array.isArray(value.expected) && value.expected.every(isEntry);
}

// Every harness the tab lists must map to a list of model ids the tab can render as options. Checking
// only that the field is an object would let a list of lists, a scalar, or a list holding a non-string
// through to `Object.entries(...).map` in the catalog column and the picker, where a shape the plugin
// declared it would never produce becomes a render failure.
function isModelCatalog(value: unknown): value is Record<string, string[]> {
  return isRecord(value)
    && Object.values(value).every((models) => Array.isArray(models)
      && models.every((model) => typeof model === 'string'));
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isCommandRestriction(value: unknown): value is CommandRestriction {
  return value === 'application-wide' || value === 'agents';
}

function isCommandRestrictions(
  value: unknown, vocabulary: readonly string[],
): value is Record<string, CommandRestriction> {
  return isRecord(value)
    && Object.entries(value).every(([command, restriction]) =>
      vocabulary.includes(command) && isCommandRestriction(restriction));
}

export function isAddRoleIntent(value: unknown): value is AddRoleIntent {
  return isRecord(value) && isName(value.name);
}

export function isRenameRoleIntent(value: unknown): value is RenameRoleIntent {
  return isRecord(value) && isName(value.name) && isName(value.next);
}

export function isDescribeRoleIntent(value: unknown): value is DescribeRoleIntent {
  return isRecord(value)
    && isName(value.name)
    && typeof value.description === 'string'
    && typeof value.expected === 'string';
}

export function isDeleteRoleIntent(value: unknown): value is DeleteRoleIntent {
  return isRecord(value) && isName(value.name);
}

export function isMoveRoleIntent(value: unknown): value is MoveRoleIntent {
  return isRecord(value) && isName(value.name) && isIndex(value.to);
}

export function isAddEntryIntent(value: unknown): value is AddEntryIntent {
  return isRecord(value)
    && isName(value.role)
    && isEntry(value.entry)
    && value.entry.missing === undefined;
}

export function isSetEntryEffortIntent(value: unknown): value is SetEntryEffortIntent {
  return isRecord(value) && isEntryPrecondition(value)
    && isIndex(value.index)
    && (typeof value.effort === 'string' || value.effort === null);
}

export function isRemoveEntryIntent(value: unknown): value is RemoveEntryIntent {
  return isRecord(value) && isEntryPrecondition(value) && isIndex(value.index);
}

export function isMoveEntryIntent(value: unknown): value is MoveEntryIntent {
  return isRecord(value) && isEntryPrecondition(value) && isIndex(value.from) && isIndex(value.to);
}

export function isAddCommandIntent(value: unknown): value is AddCommandIntent {
  return isRecord(value) && isName(value.role) && typeof value.command === 'string';
}

export function isRemoveCommandIntent(value: unknown): value is RemoveCommandIntent {
  return isRecord(value) && isName(value.role) && typeof value.command === 'string';
}

export function isRolesPayload(value: unknown): value is RolesPayload {
  if (!isRecord(value)) return false;
  const { roles, source, path: filePath, catalog, problem, nativeCommands } = value;
  return Array.isArray(roles)
    && roles.every((role) => isRecord(role)
      && isName(role.name)
      && typeof role.description === 'string'
      && Array.isArray(role.entries)
      && role.entries.every(isEntry)
      && isStringList(role.commands))
    && isRolesSource(source)
    && typeof filePath === 'string'
    && isStringList(nativeCommands)
    && isCommandRestrictions(value.commandRestrictions, nativeCommands)
    && (problem === undefined || typeof problem === 'string')
    && isRecord(catalog)
    && isModelCatalog(catalog.models)
    && Array.isArray(catalog.efforts)
    && catalog.efforts.every((effort) => typeof effort === 'string');
}
