import { z } from 'zod';
import { emptyObj, idParams } from './common.js';

const bilingual = z.object({ en: z.string().trim().min(1).max(120), mr: z.string().trim().max(120).optional() });
const bilingualPartial = z.object({ en: z.string().trim().min(1).max(120).optional(), mr: z.string().trim().max(120).optional() });

const samagri = z.array(z.object({ name: bilingual, qty: z.string().max(60).optional() })).max(100);

export const createPoojaSchema = z.object({
  body: z.object({
    name: bilingual,
    category: z.string().trim().max(60).optional(),
    icon_url: z.string().url().max(500).nullable().optional(),
    samagri_items: samagri.optional(),
    is_active: z.boolean().optional(),
  }),
  query: emptyObj,
  params: emptyObj,
});

export const updatePoojaSchema = z.object({
  body: z
    .object({
      name: bilingualPartial.optional(),
      category: z.string().trim().max(60).optional(),
      icon_url: z.string().url().max(500).nullable().optional(),
      samagri_items: samagri.optional(),
      is_active: z.boolean().optional(),
    })
    .refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
  query: emptyObj,
  params: idParams,
});

export const createLocalitySchema = z.object({
  body: z.object({
    name: bilingual,
    pincode: z.string().regex(/^\d{6}$/, 'Pincode must be 6 digits').optional(),
    is_active: z.boolean().optional(),
  }),
  query: emptyObj,
  params: emptyObj,
});

export const updateLocalitySchema = z.object({
  body: z
    .object({
      name: bilingualPartial.optional(),
      pincode: z.string().regex(/^\d{6}$/).optional(),
      is_active: z.boolean().optional(),
    })
    .refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
  query: emptyObj,
  params: idParams,
});
export const poojaIdSchema = z.object({ body: emptyObj, query: emptyObj, params: idParams });