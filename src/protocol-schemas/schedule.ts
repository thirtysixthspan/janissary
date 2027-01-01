import { z } from 'zod';

export const SCHEDULE_SCHEMAS = {
  // Close the "New schedule" dialog without scheduling (Cancel/Escape, or after a submit).
  closeScheduleLaunch: z.object({}),
};
