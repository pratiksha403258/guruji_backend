// import { z } from 'zod';
// import { SLOTS } from '../config/constants.js';
// import { objectId, dateStr, emptyObj, idParams, pageQuery } from './common.js';

// export const searchSchema = z.object({
//   body: emptyObj,
//   query: z.object({
//     pooja_id: objectId,
//     locality_id: objectId,
//     date: dateStr,
//     slot: z.enum(Object.values(SLOTS)),
//     ...pageQuery,
//   }),
//   params: emptyObj,
// });

// export const compareSchema = z.object({
//   body: emptyObj,
//   query: z.object({
//     ids: z
//       .string()
//       .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
//       .pipe(z.array(objectId).min(2, 'Pick at least 2 Gurujis').max(3, 'Compare up to 3 Gurujis')),
//     pooja_id: objectId,
//   }),
//   params: emptyObj,
// });

// export const listSchema = z.object({
//   body: emptyObj,
//   query: z.object({
//     pooja_id: objectId.optional(),
//     locality_id: objectId.optional(),
//     ...pageQuery,
//   }),
//   params: emptyObj,
// });

// export const gurujiPublicSchema = z.object({ body: emptyObj, query: emptyObj, params: idParams });





import { z } from 'zod';
import { SLOTS } from '../config/constants.js';
import { objectId, dateStr, emptyObj, idParams, pageQuery } from './common.js';

// Optional filters a family can add to any Guruji search
const gurujiFilters = {
  q: z.string().trim().min(1).max(60).optional(), // name, pathshala or specialization
  language: z.string().trim().min(2).max(30).optional(),
  min_rating: z.coerce.number().min(0).max(5).optional(),
  min_experience: z.coerce.number().int().min(0).max(80).optional(),
  max_fee: z.coerce.number().int().min(0).max(1000000).optional(), // needs pooja_id
  with_samagri: z.enum(['true', 'false']).transform((x) => x === 'true').optional(), // which fee max_fee / price sort use
  sort: z.enum(['recommended', 'rating', 'experience', 'price_low', 'price_high']).optional(),
};

export const searchSchema = z.object({
  body: emptyObj,
  query: z.object({
    pooja_id: objectId.optional(),
    locality_id: objectId.optional(),
    date: dateStr.optional(),
    slot: z.enum(Object.values(SLOTS)).optional(),
    ...gurujiFilters,
    ...pageQuery,
  }).refine(
    (q) => q.pooja_id || (q.max_fee === undefined && q.sort !== 'price_low' && q.sort !== 'price_high'),
    {
      message: 'pooja_id is required to filter or sort by price',
      path: ['pooja_id'],
    }
  ),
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
    ...gurujiFilters,
    ...pageQuery,
  }).refine((q) => q.pooja_id || (q.max_fee === undefined && q.sort !== 'price_low' && q.sort !== 'price_high'), {
    message: 'pooja_id is required to filter or sort by price',
    path: ['pooja_id'],
  }),
  params: emptyObj,
});

export const poojaFilterSchema = z.object({
  body: emptyObj,
  query: z.object({
    q: z.string().trim().min(1).max(60).optional(),
    category: z.string().trim().min(1).max(40).optional(),
  }),
  params: emptyObj,
});

export const localityFilterSchema = z.object({
  body: emptyObj,
  query: z.object({
    q: z.string().trim().min(1).max(60).optional(),
    pincode: z.string().trim().regex(/^\d{1,6}$/, 'pincode must be digits').optional(),
  }),
  params: emptyObj,
});

export const gurujiPublicSchema = z.object({ body: emptyObj, query: emptyObj, params: idParams });
export const gurujiReviewsSchema = z.object({
  body: emptyObj,
  query: z.object({ ...pageQuery }),
  params: idParams,
});