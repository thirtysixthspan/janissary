import { constants, type DatabaseSync } from 'node:sqlite';

const READ_ONLY_PRAGMAS = new Set([
  'table_info', 'table_xinfo', 'foreign_key_list', 'data_version', 'schema_version', 'user_version',
  'application_id', 'database_list', 'page_size', 'page_count', 'freelist_count', 'integrity_check',
  'quick_check', 'table_list',
]);

const DENIED_ACTIONS = new Set([
  constants.SQLITE_ATTACH,
  constants.SQLITE_DETACH,
  constants.SQLITE_COPY,
  constants.SQLITE_CREATE_TEMP_TABLE,
  constants.SQLITE_CREATE_TEMP_INDEX,
  constants.SQLITE_CREATE_TEMP_TRIGGER,
  constants.SQLITE_CREATE_TEMP_VIEW,
  constants.SQLITE_DROP_TEMP_TABLE,
  constants.SQLITE_DROP_TEMP_INDEX,
  constants.SQLITE_DROP_TEMP_TRIGGER,
  constants.SQLITE_DROP_TEMP_VIEW,
  constants.SQLITE_CREATE_VTABLE,
  constants.SQLITE_DROP_VTABLE,
]);

export function installStoreAuthorizer(database: DatabaseSync): void {
  database.setAuthorizer((action, arg1, _arg2, dbName) => {
    if (DENIED_ACTIONS.has(action)) return constants.SQLITE_DENY;
    if (action === constants.SQLITE_PRAGMA) {
      return READ_ONLY_PRAGMAS.has(String(arg1).toLowerCase()) ? constants.SQLITE_OK : constants.SQLITE_DENY;
    }
    if (action === constants.SQLITE_FUNCTION) {
      return String(arg1).toLowerCase() === 'load_extension' ? constants.SQLITE_DENY : constants.SQLITE_OK;
    }
    if (dbName !== null && dbName !== '' && dbName !== 'main') return constants.SQLITE_DENY;
    return constants.SQLITE_OK;
  });
}
