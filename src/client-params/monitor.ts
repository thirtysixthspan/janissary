import { MONITOR_SCHEMAS } from '../protocol-schemas/monitor.js';
import { schemaDecoders } from './guards.js';

export const MONITOR_PARAMS = schemaDecoders(MONITOR_SCHEMAS);
