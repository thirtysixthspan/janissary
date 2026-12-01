import { z } from 'zod';

export const lenient = <T extends z.ZodType>(branch: T) => z.union([branch, z.unknown()]);
