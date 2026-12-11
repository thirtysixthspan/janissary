import { getGitIdentity } from '../git/identity.js';
import type { ModelCatalog } from '../models/catalog-file.js';
import { getProjectTokens } from '../project/tokens.js';
import type { ClientFrame } from './protocol-frames.js';

export type OpeningFrameOptions = {
  session?: string;
  restore?: boolean;
  terminate?: boolean;
  label: string;
  depth?: number;
  origin: { origin?: string };
  catalog: ModelCatalog;
};

export function openingFrame({ session, restore, terminate, label, depth, origin, catalog }: OpeningFrameOptions): ClientFrame {
  if (session !== undefined) {
    return {
      type: 'attach', session, ...(restore && { restore: true }), ...origin,
      ...(terminate && { terminate: true }),
    };
  }
  return {
    type: 'provision', label, tokens: getProjectTokens(), identity: getGitIdentity(), ...origin,
    ...(depth !== undefined && { depth }), catalog,
  };
}
