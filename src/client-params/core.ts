import { CORE_SCHEMAS } from '../protocol-schemas/core-rpc.js';
import { schemaDecoders } from './guards.js';

export const CORE_PARAMS = schemaDecoders(CORE_SCHEMAS);
