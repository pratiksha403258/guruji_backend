import { z } from 'zod';
import { LANGUAGES } from '../config/constants.js';
import { emptyObj } from './common.js';

export const updateMeSchema = z.object({
  body: z
    .object({
      full_name: z.string().trim().min(2).max(80).optional(),
      pref_lang: z.enum([LANGUAGES.EN, LANGUAGES.MR]).optional(),
      fcm_token: z.string().max(500).nullable().optional(),
      full_name_mr: z.string().trim().max(80).optional(),
    })
    .refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
  query: emptyObj,
  params: emptyObj,
});
