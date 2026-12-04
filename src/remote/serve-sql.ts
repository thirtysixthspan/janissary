import { DatabaseSync } from 'node:sqlite';
import { errorText } from '../error-text.js';
import { DatabaseBrowser } from '../database/browser.js';
import { isMemoryStoreId, memoryStorePath } from '../memory/directory.js';
import type { ServerFrame } from './protocol-frames.js';
import { installStoreAuthorizer } from './serve-sql-authorizer.js';
import type { RemoteProcesses } from './serve-processes.js';
import type { RemoteSqlRequestFrame } from './sql-frames.js';

const BUSY_TIMEOUT_MS = 5000;

type OpenStore = { browser: DatabaseBrowser; handle: DatabaseSync };
const openStores = new Map<string, OpenStore>();

function storeFor(id: string, store: string, emit: (frame: ServerFrame) => void): DatabaseBrowser {
  const existing = openStores.get(id);
  if (existing) return existing.browser;
  const handle = new DatabaseSync(memoryStorePath(store), { timeout: BUSY_TIMEOUT_MS });
  installStoreAuthorizer(handle);
  const browser = new DatabaseBrowser({
    open: () => ({ handle }),
    onResult: (result) => emit({ type: 'sql-reply', id, request: result.requestId, result }),
  });
  openStores.set(id, { browser, handle });
  return browser;
}

export function answerSqlRequest(
  frame: RemoteSqlRequestFrame,
  processes: RemoteProcesses | undefined,
  emit: (frame: ServerFrame) => void,
): void {
  const state = processes?.states().find((entry) => entry.id === frame.id);
  const store = processes?.storeFor(frame.id);
  const refusal = { type: 'sql-reply', id: frame.id, request: frame.request, error: 'No live memory store for this process on this host.' } as const;
  if (state === undefined || store === undefined || state.harness === undefined || state.memory !== true
    || !isMemoryStoreId(store)) {
    emit(refusal);
    return;
  }
  try {
    const browser = storeFor(frame.id, store, emit);
    const { database, request, operation } = frame;
    switch (operation.action) {
    case 'create': { browser.create(database, request); break; }
    case 'schema': { browser.schema(database, request); break; }
    case 'query': { browser.query(database, request, operation.query); break; }
    case 'run': { browser.run(database, request, operation.sql, operation.returnsRows); break; }
    case 'updateCell': { browser.updateCell(database, request, operation.row, operation.column, operation.value); break; }
    case 'insertRow': { browser.insertRow(database, request, operation.object, operation.cells); break; }
    case 'deleteRow': { browser.deleteRow(database, request, operation.row); break; }
    case 'export': { browser.exportObject(database, request, operation.query, operation.format); break; }
    }
  } catch (error) {
    emit({ type: 'sql-reply', id: frame.id, request: frame.request, error: errorText(error) });
  }
}

export function releaseSqlStore(id: string): void {
  const entry = openStores.get(id);
  if (entry === undefined) return;
  openStores.delete(id);
  entry.browser.dispose();
  entry.handle.close();
}
