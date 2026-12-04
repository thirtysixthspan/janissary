import path from 'node:path';
import type { TabPluginServerCapabilities } from '../api.js';
import type { SqlPayload } from './shared.js';
import type { SqlTabs } from './tabs.js';
import { databasesFrom, emptyPayload, instanceKeyFor, refs, remoteInstanceKey, type SqlRemoteTarget } from './tabs.js';
import { dispatch, planRequest } from './request.js';

/** What `db sqlite query` already says for a database that is not there, reused word for word. */
export const UNKNOWN_DATABASE = (name: string): string =>
  `No database named "${name}". Create it with: db sqlite create ${name}`;

/**
 * Open or focus one database's tab, and read its schema the first time.
 *
 * A tab already open keeps the payload it has — its filters, its page, its exports — so `sql notes`
 * twice focuses the tab that is already there rather than resetting it.
 *
 * A name the registry has never heard of is refused rather than created, because reading a schema
 * opens a connection and opening a connection creates the file: a name that is a typo would leave an
 * empty database behind that nothing ever asked for. `db sqlite create <name>` is how a database is
 * made.
 */
export function openDatabase(
  database: string,
  capabilities: TabPluginServerCapabilities,
  tabs: SqlTabs,
  remote?: SqlRemoteTarget,
  sourceLabel?: string,
): void {
  const isPath = path.isAbsolute(database);
  if (!isPath && remote === undefined) {
    const known = databasesFrom(capabilities).databases.some((entry) => entry.name === database);
    if (!known) capabilities.rejectRequest(UNKNOWN_DATABASE(database));
  }
  const title = isPath ? path.basename(database).replace(/\.sqlite$/i, '') : database.replace(/\.sqlite$/i, '');
  const key = remote === undefined ? instanceKeyFor(database) : remoteInstanceKey(remote.session, remote.process, database);
  // A tab closed since its payload was kept would otherwise come back with that payload — and any
  // request it was still waiting on — instead of reading its schema afresh.
  tabs.prune(capabilities.ownTabKeys());
  const existing = tabs.read(key);
  if (existing) {
    capabilities.openOrFocusTab(key, () => ({ title, payload: existing }));
    if (remote !== undefined && sourceLabel !== undefined && !capabilities.joinRemoteWorkspace(key, sourceLabel)) {
      capabilities.closeOwnTab(key);
    }
    return;
  }
  const empty = emptyPayload(database, refs(databasesFrom(capabilities).databases));
  const seed: SqlPayload = isPath ? { ...empty, databasePath: database } : empty;
  if (remote !== undefined) {
    tabs.rememberRemote(key, remote);
    capabilities.openOrFocusTab(key, () => ({ title, payload: seed }));
    if (sourceLabel !== undefined && !capabilities.joinRemoteWorkspace(key, sourceLabel)) {
      capabilities.closeOwnTab(key);
      return;
    }
  }
  // The tab is opened and recorded before the schema is asked for: the host delivers the answer
  // synchronously, and a notification for a plugin with no open tab is dropped rather than queued,
  // so asking first loses the answer outright and leaves the tab on `Loading…` forever.
  dispatch(key, seed, planRequest('schema', seed), capabilities, tabs, (payload) => {
    capabilities.openOrFocusTab(key, () => ({ title, payload }));
  });
}
