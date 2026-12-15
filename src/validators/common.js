import { z } from 'zod';
import { isValidDateStr } from '../utils/date.js';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
export const dateStr = z
  .string()
  .refine(isValidDateStr, 'Date must be a valid YYYY-MM-DD');
export const emptyObj = z.object({}).optional();
export const idParams = z.object({ id: objectId });

export const pageQuery = {
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
};


