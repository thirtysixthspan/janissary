import { messageBus } from '../bus.js';
import type { DatabaseGridQuery, DatabaseResultView } from '../protocol.js';
import type { Managers } from '../managers.js';
import type { RemoteSqlOperation } from '../remote/sql-frames.js';
import type { RemoteDatabaseTarget, TabPluginTopicAction } from './api-topics.js';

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

function withholdRemotePaths(result: DatabaseResultView): DatabaseResultView {
  if (result.kind === 'export') return { ...result, path: '' };
  if (result.kind === 'query' && result.report !== undefined) {
    return { ...result, report: { text: result.report.text } };
  }
  return result;
}

function publish(managers: Managers, result: DatabaseResultView): void {
  managers.database.browseRecord(result);
  messageBus.emit('databases', { type: 'changed' });
}

export function isRemoteDatabaseAction(action: TabPluginTopicAction): action is DatabaseAction & { remote: RemoteDatabaseTarget } {
  return action.topic === 'databases' && action.remote !== undefined;
}

export function runRemoteDatabaseAction(managers: Managers, action: DatabaseAction & { remote: RemoteDatabaseTarget }): void {
  const channel = managers.remote.entryForSession(action.remote.session)?.channel;
  if (channel === undefined) { publish(managers, refusal(action, 'Remote connection unavailable.')); return; }
  const target = action.remote;
  void channel.requestSql(target, action.database, operationOf(action)).then(
    (reply) => {
      const result = reply.result === undefined
        ? refusal(action, reply.error ?? 'Remote SQL request failed.')
        : withholdRemotePaths(reply.result);
      publish(managers, result);
    },
    (error: unknown) => {
      publish(managers, refusal(action, error instanceof Error ? error.message : 'Remote SQL request failed.'));
    },
  );
}
