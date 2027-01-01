import { z } from 'zod';

export const SESSION_SCHEMAS = {
  // The metadata row's control, both verbs behind one method: a per-verb method would be two
  // dispatcher arms and two decoders for one decision the row already made.
  remoteSession: z.object({ action: z.enum(['detach', 'attach']), label: z.string() }),
};
