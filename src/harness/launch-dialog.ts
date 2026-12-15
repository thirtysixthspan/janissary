import { homedir } from 'node:os';
import { messageBus } from '../bus.js';
import { rolesListing } from '../commands/roles.js';
import type { Managers } from '../managers.js';
import type { HarnessLaunchView } from '../protocol.js';
import { readRolesFile } from '../plugins/roles/roles-file.js';
import { autoApproveHarnessNames } from './auto-approve.js';
import { autoResumeHarnessNames } from './auto-resume.js';
import { EFFORT_LEVELS } from './effort-levels.js';
import { HARNESS_NAMES } from './index.js';

// The server-held state behind the "New harness" launch dialog: whether it is open and the role
// data read once per open. `HarnessManager` delegates its public dialog methods here so the
// manager keeps only the launch itself.
export class HarnessLaunchDialogState {
  private launchDialogOpen = false;
  private launchRoleEntries: HarnessLaunchView['roleEntries'] = [];
  private launchableRoleNames: HarnessLaunchView['launchableRoleNames'] = [];

  constructor(private readonly managers: Managers) {}

  // Open the dialog (bare `harness`). Held as a flag, mirroring `CommandManager`'s `pendingRoute`;
  // surfaced to the client via `harnessLaunchView()`.
  openLaunchDialog(): void {
    this.launchDialogOpen = true;
    // Read once per open. To make roles live while the dialog stays open, re-read here behind an
    // mtime check rather than changing the shape of every snapshot.
    const { roles } = readRolesFile(homedir(), this.managers.tab.launchDir, { create: false });
    this.launchRoleEntries = roles.map((role) => role.entries.map(({ harness, model }) => ({ harness, model })));
    const catalog = {
      models: Object.fromEntries(HARNESS_NAMES.map((name) => [name, this.managers.models.modelsFor(name)])),
      efforts: [...EFFORT_LEVELS],
    };
    this.launchableRoleNames = rolesListing(roles, catalog).roles
      .filter((role) => role.models.length > 0 && !/\s/.test(role.name))
      .map((role) => role.name);
    messageBus.emit('state', { type: 'dirty' });
  }

  // Close the dialog (Cancel/Escape, or once a launch has been submitted).
  closeLaunchDialog(): void {
    this.launchDialogOpen = false;
    this.launchRoleEntries = [];
    this.launchableRoleNames = [];
    messageBus.emit('state', { type: 'dirty' });
  }

  // The dialog's catalog while open, or null when closed: the harness names and each harness's
  // known models, built fresh from `HARNESS_NAMES`/the catalog manager so an override of
  // `known-models.json` is reflected.
  harnessLaunchView(): HarnessLaunchView | null {
    if (!this.launchDialogOpen) return null;
    const models = Object.fromEntries(HARNESS_NAMES.map((name) => [name, this.managers.models.modelsFor(name)]));
    return {
      names: HARNESS_NAMES, models, autoApprove: autoApproveHarnessNames(), autoResume: autoResumeHarnessNames(),
      roleEntries: this.launchRoleEntries,
      launchableRoleNames: this.launchableRoleNames,
    };
  }
}
