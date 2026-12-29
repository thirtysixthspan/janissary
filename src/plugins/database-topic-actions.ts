import { messageBus } from '../bus.js';
import { withholdRemotePaths } from '../protocol/database.js';
import type { DatabaseGridQuery, DatabaseResultView } from '../protocol.js';
import type { Managers } from '../managers.js';
import type { RemoteSqlOperation } from '../remote/sql-frames.js';
import type { RemoteDatabaseTarget, TabPluginTopicAction } from './api/topics/index.js';

type DatabaseAction = Extract<TabPluginTopicAction, { topic: 'databases' }>;

function operationOf(action: DatabaseAction): RemoteSqlOperation {
  switch (action.action) {
  case 'create': { return { action: 'create' }; }
  case 'schema': { return { action: 'schema' }; }
  case 'query': { return { action: 'query', query: action.query }; }
  case 'run': { return { action: 'run', sql: action.sql, returnsRows: action.returnsRows }; }
  case 'updateCell': {
    return { action: 'updateCell', row: action.row, column: action.column, value: action.value };
  }
  case 'insertRow': { return { action: 'insertRow', object: action.object, cells: action.cells }; }
  case 'deleteRow': { return { action: 'deleteRow', row: action.row }; }
  case 'export': { return { action: 'export', query: action.query, format: action.format }; }
  }
}

function emptyGrid(query: DatabaseGridQuery) {
  return {
    sql: '', parameters: [], columns: [], rows: [], total: 0, unfilteredTotal: 0,
    offset: query.offset, limit: query.limit, order: [],
  };
}

function refusal(action: DatabaseAction, error: string): DatabaseResultView {
  const { requestId, database } = action;
  switch (action.action) {
  case 'create':
  case 'schema': { return { kind: 'schema', requestId, database, objects: [], error }; }
  case 'query': { return { kind: 'query', requestId, database, grid: emptyGrid(action.query), error }; }
  case 'run': { return { kind: 'write', requestId, database, sql: action.sql, parameters: [], changed: 0, error }; }
  case 'updateCell':
  case 'deleteRow': { return { kind: 'write', requestId, database, sql: '', parameters: [], changed: 0, error }; }
  case 'insertRow': { return { kind: 'write', requestId, database, sql: '', parameters: [], changed: 0, error }; }
  case 'export': { return { kind: 'export', requestId, database, path: '', name: '', size: '', rows: 0, error }; }
  }
}

function publish(managers: Managers, result: DatabaseResultView): void {
  managers.database.browseRecord(result);
  messageBus.emit('databases', { type: 'changed' });
}

function isRemoteDatabaseAction(action: DatabaseAction): action is DatabaseAction & { remote: RemoteDatabaseTarget } {
  return action.remote !== undefined;
}

function runRemoteDatabaseAction(managers: Managers, action: DatabaseAction & { remote: RemoteDatabaseTarget }): void {
  const channel = managers.remote.entryForSession(action.remote.session)?.channel;
  if (channel === undefined) { publish(managers, refusal(action, 'Remote connection unavailable.')); return; }
  const target = action.remote;
  void channel.requestSql(target, action.database, operationOf(action)).then(
    (reply) => {
      let result: DatabaseResultView;
      if (reply.result === undefined) {
        result = refusal(action, reply.error ?? 'Remote SQL request failed.');
      } else {
        result = reply.stagedPath ? reply.result : withholdRemotePaths(reply.result);
      }
      publish(managers, result);
    },
    (error: unknown) => {
      publish(managers, refusal(action, error instanceof Error ? error.message : 'Remote SQL request failed.'));
    },
  );
}

// Every database-browser verb, each one delegated to the manager method that owns it. The request
// id the plugin minted rides through and is stamped on the answer; the emit is what carries that
// answer back, since `topicAction` returns nothing. One emit per action, whatever the action was —
// the rate is bounded by what a person did, not by how much data came back.
export function actOnDatabases(managers: Managers, action: DatabaseAction): void {
  if (isRemoteDatabaseAction(action)) { runRemoteDatabaseAction(managers, action); return; }
  const database = managers.database;
  const id = action.requestId;
  switch (action.action) {
    case 'create': { database.browseCreate(action.database, id); break; }
    case 'schema': { database.browseSchema(action.database, id); break; }
    case 'query': { database.browseQuery(action.database, id, action.query); break; }
    case 'run': { database.browseRun(action.database, id, action.sql, action.returnsRows); break; }
    case 'updateCell': { database.browseUpdateCell(action.database, id, action.row, action.column, action.value); break; }
    case 'insertRow': { database.browseInsertRow(action.database, id, action.object, action.cells); break; }
    case 'deleteRow': { database.browseDeleteRow(action.database, id, action.row); break; }
    case 'export': { database.browseExport(action.database, id, action.query, action.format); break; }
  }
  messageBus.emit('databases', { type: 'changed' });
}
