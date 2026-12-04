import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { errorText } from '../error-text.js';
import { DatabaseBrowser } from '../database/browser.js';
import { isMemoryStoreId, memoryStorePath } from '../memory/directory.js';
import type { ServerFrame } from './protocol-frames.js';
import { installStoreAuthorizer } from './serve-sql-authorizer.js';
import type { RemoteProcesses } from './serve-processes.js';
import type { RemoteSqlRequestFrame } from './sql-frames.js';
import { emitSqlResult } from './serve-sql-artifacts.js';

const BUSY_TIMEOUT_MS = 5000;

type OpenStore = { store: string; browser: DatabaseBrowser; handle: DatabaseSync };
const openStores = new Map<string, OpenStore>();
let inFlight = 0;
let drain: PromiseWithResolvers<void> | undefined;

function storeKey(id: string, store: string): string {
  return `${id}\u{0}${store}`;
}

function storeFor(id: string, store: string, emit: (frame: ServerFrame) => void): DatabaseBrowser {
  const key = storeKey(id, store);
  const existing = openStores.get(key);
  if (existing?.store === store) return existing.browser;
  releaseSqlStore(id);
  const handle = new DatabaseSync(memoryStorePath(store), { timeout: BUSY_TIMEOUT_MS });
  installStoreAuthorizer(handle);
  const browser = new DatabaseBrowser({
    open: () => ({ handle }),
    onResult: (result) => emitSqlResult(id, result, emit),
  });
  openStores.set(key, { store, browser, handle });
  return browser;
}

export function answerSqlRequest(
  frame: RemoteSqlRequestFrame,
  processes: RemoteProcesses | undefined,
  emit: (frame: ServerFrame) => void,
  accepting = true,
): void {
  const refusal = { type: 'sql-reply', id: frame.id, request: frame.request, error: 'No live memory store for this process on this host.' } as const;
  if (!accepting) { emit(refusal); return; }
  inFlight += 1;
  try {
    answer(frame, processes, emit, refusal);
  } finally {
    inFlight -= 1;
    if (inFlight === 0 && drain !== undefined) {
      const pending = drain;
      drain = undefined;
      pending.resolve();
    }
  }
}

function answer(
  frame: RemoteSqlRequestFrame,
  processes: RemoteProcesses | undefined,
  emit: (frame: ServerFrame) => void,
  refusal: { type: 'sql-reply'; id: string; request: string; error: string },
): void {
  const state = processes?.states().find((entry) => entry.id === frame.id);
  const store = processes?.storeFor(frame.id);
  if (state === undefined || store === undefined || state.harness === undefined || state.memory !== true
    || !isMemoryStoreId(store)) {
    emit(refusal);
    return;
  }
  if (!existsSync(memoryStorePath(store))) {
    emit({ type: 'sql-reply', id: frame.id, request: frame.request, error: `No memory store "${store}".` });
    processes?.clearStore(frame.id);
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

export function settleSqlRequests(): Promise<void> | undefined {
  if (inFlight === 0) return undefined;
  return (drain ??= Promise.withResolvers<void>()).promise;
}

export function releaseSqlStore(id: string): void {
  const prefix = `${id}\u{0}`;
  for (const [key, entry] of openStores) {
    if (!key.startsWith(prefix)) continue;
    openStores.delete(key);
    entry.browser.dispose();
    entry.handle.close();
  }
}

export function releaseAllSqlStores(): void {
  for (const key of openStores.keys()) {
    const entry = openStores.get(key);
    if (entry === undefined) continue;
    openStores.delete(key);
    entry.browser.dispose();
    entry.handle.close();
  }
}
