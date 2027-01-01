import { FILE_NAVIGATOR_SCHEMAS } from '../protocol-schemas/file-navigator.js';
import { schemaDecoders } from './guards.js';

export const FILE_NAVIGATOR_PARAMS = schemaDecoders(FILE_NAVIGATOR_SCHEMAS);
