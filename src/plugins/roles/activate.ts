import { homedir } from 'node:os';
import {
  defineIntents,
  noFileOpener,
  type TabPluginActivation,
  type TabPluginServerCapabilities,
} from '../api/index.js';
import {
  isAddEntryIntent,
  isAddCommandIntent,
  isAddRoleIntent,
  isDeleteRoleIntent,
  isDescribeRoleIntent,
  isMoveEntryIntent,
  isMoveRoleIntent,
  isRemoveCommandIntent,
  isRemoveEntryIntent,
  isRenameRoleIntent,
  isRolesPayload,
  isSetEntryEffortIntent,
  NATIVE_ACP_COMMANDS,
  type AddEntryIntent,
  type AddCommandIntent,
  type CommandRestriction,
  type EntryPrecondition,
  type LaunchCatalog,
  type Role,
  type RolesPayload,
  type MoveEntryIntent,
  type RemoveEntryIntent,
  type RemoveCommandIntent,
  type SetEntryEffortIntent,
} from './shared.js';
import { readRolesFile, writeRolesFile, type RolesRead } from './roles-file.js';
import { commandRestrictionsFrom } from './command-policy.js';
import {
  addEntry, addRole, addRoleCommand, deleteRole, describeRole, moveEntry, moveRole,
  removeEntry, removeRoleCommand, renameRole, matchesEntrySnapshot, setEntryEffort,
} from './role-edits.js';

const INSTANCE_KEY = 'roles';
const TAB_TITLE = 'roles';
const INVALID_COMMANDS_DATA = 'invalid commands topic data';

// `home` is a test seam, exactly as the search plugin's scan reader is: production passes nothing
// and the user's home directory is read, while a test points the activation at a temporary one.
export function activate(home: string = homedir()): TabPluginActivation {
  // Every editing intent joins this chain before its read-modify-write, so two rapid edits cannot
  // interleave and lose one: the second reads only once the first has settled, whichever way it
  // went.
  let queue: Promise<unknown> = Promise.resolve();
  let rememberedRoot: string | undefined;
  let lastRestrictions: Record<string, CommandRestriction> | undefined;

  const settle = async (previous: Promise<unknown>): Promise<void> => {
    try {
      await previous;
    } catch {
      // The edit that failed already answered its own caller; the chain continues.
    }
  };

  const rememberRoot = (capabilities: TabPluginServerCapabilities): string => {
    rememberedRoot = capabilities.originTab()?.root ?? process.cwd();
    return rememberedRoot;
  };

  const payloadFrom = (
    read: RolesRead,
    catalog: LaunchCatalog,
    commandRestrictions: Record<string, CommandRestriction>,
  ): RolesPayload => ({
    roles: read.roles.map((role) => ({
      ...role,
      entries: role.entries.map(({ harness, model, effort }) => {
        const models = Object.hasOwn(catalog.models, harness) ? catalog.models[harness] : undefined;
        const entry = { harness, model, ...(effort !== undefined && { effort }) };
        return models?.includes(model) ? entry : { ...entry, missing: true };
      }),
    })),
    source: read.source,
    nativeCommands: [...NATIVE_ACP_COMMANDS],
    commandRestrictions,
    path: read.path,
    ...(read.problem !== undefined && { problem: read.problem }),
    catalog,
  });

  const publish = (
    capabilities: TabPluginServerCapabilities, root: string, create = true,
  ): void => {
    const read = readRolesFile(home, root, { create });
    lastRestrictions = commandRestrictionsFrom(capabilities.topicData('commands')) ?? lastRestrictions;
    const commandRestrictions = lastRestrictions;
    if (commandRestrictions === undefined) return;
    capabilities.updateTab(INSTANCE_KEY, () => ({
      payload: payloadFrom(read, capabilities.harnessLaunchCatalog(), commandRestrictions),
    }));
  };

  // The one shape every editing intent takes: read the file in effect, refuse the edit when the
  // file itself is unusable (an edit would rewrite the damage), apply it, write, and republish
  // from what the file now holds. A failed write is a rejection and leaves the payload unchanged.
  const edit = async (
    capabilities: TabPluginServerCapabilities,
    apply: (roles: Role[]) => Role[],
    precondition?: EntryPrecondition,
  ): Promise<null> => {
    const root = rememberRoot(capabilities);
    const run = async (): Promise<null> => {
      const read = readRolesFile(home, root);
      // A read whose `unusablePath` is set is one whose own file does not fully back an edit — either
      // nothing decoded, or some roles/entries were dropped — and writing from it would rewrite the
      // whole file from the decoded part, silently discarding what was dropped. Refuse the edit
      // instead so the damaged file is left exactly as it is until it is fixed by hand. A problem
      // about a file the tab fell back from is not one of these: the file in effect is whole, so it
      // takes the edit and the skipped file stays untouched.
      if (read.source === 'default' || read.unusablePath !== undefined) {
        return capabilities.rejectRequest(`roles.json at ${read.unusablePath ?? read.path} is unusable — fix the file before editing roles.`);
      }
      if (precondition && !matchesEntrySnapshot(read.roles, precondition)) {
        publish(capabilities, root);
        return capabilities.rejectRequest(`The entries of role "${precondition.role}" changed elsewhere — retry the edit on the current list. Nothing was written.`);
      }
      const nextRoles = apply(read.roles);
      if (nextRoles === read.roles) return null;
      if (!writeRolesFile(read.path, nextRoles)) {
        return capabilities.rejectRequest(`Could not write roles.json at ${read.path}.`);
      }
      publish(capabilities, root);
      return null;
    };
    const next = (async () => {
      await settle(queue);
      return run();
    })();
    queue = next;
    return next;
  };

  return {
    isPayload: isRolesPayload,
    opener: noFileOpener('roles'),
    command(argument, capabilities) {
      const root = rememberRoot(capabilities);
      if (argument.trim().length > 0) return capabilities.rejectRequest('Usage: roles');
      const commandRestrictions = commandRestrictionsFrom(capabilities.topicData('commands'));
      if (commandRestrictions === undefined) return capabilities.reportFailure(INVALID_COMMANDS_DATA);
      lastRestrictions = commandRestrictions;
      capabilities.openOrFocusTab(INSTANCE_KEY, () => ({
        title: TAB_TITLE,
        payload: payloadFrom(
          readRolesFile(home, root), capabilities.harnessLaunchCatalog(), commandRestrictions,
        ),
      }));
    },
    notify(notification, capabilities) {
      if (notification.topic !== 'models' && notification.topic !== 'commands') return;
      publish(capabilities, rememberedRoot ?? process.cwd(), false);
    },
    intent: defineIntents('roles', isRolesPayload, {
      'add-role': {
        payload: isAddRoleIntent,
        run: (_tab, value: { name: string }, capabilities) =>
          edit(capabilities, (roles) => addRole(roles, value.name)),
      },
      'add-command': {
        payload: isAddCommandIntent,
        run: (_tab, value: AddCommandIntent, capabilities) =>
          edit(capabilities, (roles) => addRoleCommand(roles, value.role, value.command)),
      },
      'remove-command': {
        payload: isRemoveCommandIntent,
        run: (_tab, value: RemoveCommandIntent, capabilities) =>
          edit(capabilities, (roles) => removeRoleCommand(roles, value.role, value.command)),
      },
      'rename-role': {
        payload: isRenameRoleIntent,
        run: (_tab, value: { name: string; next: string }, capabilities) =>
          edit(capabilities, (roles) => renameRole(roles, value.name, value.next)),
      },
      'describe-role': {
        payload: isDescribeRoleIntent,
        run: (_tab, value: { name: string; description: string; expected: string }, capabilities) =>
          edit(capabilities, (roles) => describeRole(roles, value.name, value.description, value.expected)),
      },
      'delete-role': {
        payload: isDeleteRoleIntent,
        run: (_tab, value: { name: string }, capabilities) =>
          edit(capabilities, (roles) => deleteRole(roles, value.name)),
      },
      'move-role': {
        payload: isMoveRoleIntent,
        run: (_tab, value: { name: string; to: number }, capabilities) =>
          edit(capabilities, (roles) => moveRole(roles, value.name, value.to)),
      },
      'add-entry': {
        payload: isAddEntryIntent,
        run: (_tab, value: AddEntryIntent, capabilities) =>
          edit(capabilities, (roles) => addEntry(roles, value.role, value.entry)),
      },
      'set-entry-effort': {
        payload: isSetEntryEffortIntent,
        run: (_tab, value: SetEntryEffortIntent, capabilities) =>
          edit(capabilities, (roles) => setEntryEffort(roles, value.role, value.index, value.effort), value),
      },
      'remove-entry': {
        payload: isRemoveEntryIntent,
        run: (_tab, value: RemoveEntryIntent, capabilities) =>
          edit(capabilities, (roles) => removeEntry(roles, value.role, value.index), value),
      },
      'move-entry': {
        payload: isMoveEntryIntent,
        run: (_tab, value: MoveEntryIntent, capabilities) =>
          edit(capabilities, (roles) => moveEntry(roles, value.role, value.from, value.to), value),
      },
    }),
  };
}
