// import { z } from 'zod';
// import { isValidDateStr } from '../utils/date.js';

// export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
// export const dateStr = z
//   .string()
//   .refine(isValidDateStr, 'Date must be a valid YYYY-MM-DD');
// export const emptyObj = z.object({}).optional();
// export const idParams = z.object({ id: objectId });

// export const pageQuery = {
//   page: z.coerce.number().int().min(1).optional(),
//   limit: z.coerce.number().int().min(1).max(100).optional(),
// };


import { z } from 'zod';
import { isValidDateStr } from '../utils/date.js';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
// Accepts 31-12-2026, 31/12/2026 and 2026-12-31. Whatever comes in, the server works with YYYY-MM-DD internally.
const toIsoDate = (s) => (/^\d{2}[-/]\d{2}[-/]\d{4}$/.test(s) ? s.split(/[-/]/).reverse().join('-') : s);
export const dateStr = z
  .string()
  .trim()
  .transform(toIsoDate)
  .refine(isValidDateStr, 'Date must be a valid DD-MM-YYYY');
export const emptyObj = z.object({}).optional();
export const idParams = z.object({ id: objectId });

export const pageQuery = {
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
};