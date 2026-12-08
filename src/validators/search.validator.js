import { z } from 'zod';
import { SLOTS } from '../config/constants.js';
import { objectId, dateStr, emptyObj, idParams, pageQuery } from './common.js';

export const searchSchema = z.object({
  body: emptyObj,
  query: z.object({
    pooja_id: objectId,
    locality_id: objectId,
    date: dateStr,
    slot: z.enum(Object.values(SLOTS)),
    ...pageQuery,
  }),
  params: emptyObj,
});

export const compareSchema = z.object({
  body: emptyObj,
  query: z.object({
    ids: z
      .string()
      .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
      .pipe(z.array(objectId).min(2, 'Pick at least 2 Gurujis').max(3, 'Compare up to 3 Gurujis')),
    pooja_id: objectId,
  }),
  params: emptyObj,
});

export const listSchema = z.object({
  body: emptyObj,
  query: z.object({
    pooja_id: objectId.optional(),
    locality_id: objectId.optional(),
    ...pageQuery,
  }),
  params: emptyObj,
});

export const gurujiPublicSchema = z.object({ body: emptyObj, query: emptyObj, params: idParams });
