import { SCHEDULE_SCHEMAS } from '../protocol-schemas/schedule.js';
import { schemaDecoders } from './guards.js';

export const SCHEDULE_PARAMS = schemaDecoders(SCHEDULE_SCHEMAS);
