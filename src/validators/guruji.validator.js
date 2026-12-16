// import { z } from 'zod';
// import { BLOCK_SLOTS } from '../config/constants.js';
// import { objectId, dateStr, emptyObj, idParams } from './common.js';

// const strList = (max, itemMax) => z.array(z.string().trim().min(1).max(itemMax)).max(max);

// export const saveProfileSchema = z.object({
//   body: z
//     .object({
//       full_name: z.string().trim().min(2).max(80),
//       bio_en: z.string().trim().max(1000).optional().default(''),
//       bio_mr: z.string().trim().max(1000).optional().default(''),
//       experience_years: z.coerce.number().min(0).max(80),
//       pathshala_name: z.string().trim().max(160).optional().default(''),
//       education: z
//         .array(
//           z.object({
//             degree: z.string().trim().min(1).max(120),
//             institute: z.string().trim().max(160).optional().default(''),
//             year: z.coerce.number().int().min(1950).max(2100).nullable().optional(),
//           })
//         )
//         .max(10)
//         .optional()
//         .default([]),
//       languages: strList(10, 30).min(1, 'Select at least one language'),
//       specializations: strList(20, 60).optional().default([]),
//       service_locality_ids: z.array(objectId).min(1, 'Select at least one service area').max(30),
//     })
//     .refine((b) => b.bio_en || b.bio_mr, { message: 'Add a short bio (English or Marathi)', path: ['bio_en'] }),
//   query: emptyObj,
//   params: emptyObj,
// });

// export const poojaIdParams = z.object({ poojaId: objectId });

// export const upsertGurujiPoojaSchema = z.object({
//   body: z
//     .object({
//       fee_without_samagri: z.coerce.number().int().min(0).max(1000000).optional(),
//       fee_with_samagri: z.coerce.number().int().min(0).max(1000000).optional(),
//       duration_min: z.coerce.number().int().min(15).max(1440).optional(),
//       is_active: z.boolean().optional(),
//     })
//     .refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
//   query: emptyObj,
//   params: poojaIdParams,
// });

// export const createCustomPoojaSchema = z.object({
//   body: z
//     .object({
//       name_en: z.string().trim().min(2).max(100),
//       name_mr: z.string().trim().max(100).optional(),
//       category: z.string().trim().max(60).optional(),
//       samagri_items: z
//         .array(z.object({ name: z.string().trim().min(1).max(100), qty: z.string().trim().max(40).optional() }))
//         .max(60)
//         .optional(),
//       fee_without_samagri: z.coerce.number().int().min(0).max(1000000),
//       fee_with_samagri: z.coerce.number().int().min(0).max(1000000),
//       duration_min: z.coerce.number().int().min(15).max(1440).optional(),
//     })
//     .strict(),
//   query: emptyObj,
//   params: emptyObj,
// });

// export const deleteCustomPoojaSchema = z.object({ body: emptyObj, query: emptyObj, params: poojaIdParams });

// export const availabilityQuerySchema = z.object({
//   body: emptyObj,
//   query: z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'month must be YYYY-MM') }),
//   params: emptyObj,
// });

// export const addBlockSchema = z.object({
//   body: z.object({ date: dateStr, slot: z.enum(Object.values(BLOCK_SLOTS)) }),
//   query: emptyObj,
//   params: emptyObj,
// });

// export const deleteBlockSchema = z.object({ body: emptyObj, query: emptyObj, params: idParams });





import { z } from 'zod';
import { BLOCK_SLOTS } from '../config/constants.js';
import { objectId, dateStr, emptyObj, idParams, pageQuery } from './common.js';

const strList = (max, itemMax) => z.array(z.string().trim().min(1).max(itemMax)).max(max);

export const saveProfileSchema = z.object({
  body: z
    .object({
      full_name: z.string().trim().min(2).max(80),
      bio_en: z.string().trim().max(1000).optional().default(''),
      bio_mr: z.string().trim().max(1000).optional().default(''),
      experience_years: z.coerce.number().min(0).max(80),
      pathshala_name: z.string().trim().max(160).optional().default(''),
      education: z
        .array(
          z.object({
            degree: z.string().trim().min(1).max(120),
            institute: z.string().trim().max(160).optional().default(''),
            year: z.coerce.number().int().min(1950).max(2100).nullable().optional(),
          })
        )
        .max(10)
        .optional()
        .default([]),
      languages: strList(10, 30).min(1, 'Select at least one language'),
      specializations: strList(20, 60).optional().default([]),
      service_locality_ids: z.array(objectId).min(1, 'Select at least one service area').max(30),
    })
    .refine((b) => b.bio_en || b.bio_mr, { message: 'Add a short bio (English or Marathi)', path: ['bio_en'] }),
  query: emptyObj,
  params: emptyObj,
});

export const poojaIdParams = z.object({ poojaId: objectId });

export const upsertGurujiPoojaSchema = z.object({
  body: z
    .object({
      fee_without_samagri: z.coerce.number().int().min(0).max(1000000).optional(),
      fee_with_samagri: z.coerce.number().int().min(0).max(1000000).optional(),
      duration_min: z.coerce.number().int().min(15).max(1440).optional(),
      is_active: z.boolean().optional(),
    })
    .refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
  query: emptyObj,
  params: poojaIdParams,
});

export const createCustomPoojaSchema = z.object({
  body: z
    .object({
      name_en: z.string().trim().min(2).max(100),
      name_mr: z.string().trim().max(100).optional(),
      category: z.string().trim().max(60).optional(),
      samagri_items: z
        .array(z.object({ name: z.string().trim().min(1).max(100), qty: z.string().trim().max(40).optional() }))
        .max(60)
        .optional(),
      fee_without_samagri: z.coerce.number().int().min(0).max(1000000),
      fee_with_samagri: z.coerce.number().int().min(0).max(1000000),
      duration_min: z.coerce.number().int().min(15).max(1440).optional(),
    })
    .strict(),
  query: emptyObj,
  params: emptyObj,
});

export const deleteCustomPoojaSchema = z.object({ body: emptyObj, query: emptyObj, params: poojaIdParams });

export const myReviewsSchema = z.object({ body: emptyObj, query: z.object({ ...pageQuery }), params: emptyObj });

export const availabilityQuerySchema = z.object({
  body: emptyObj,
  query: z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'month must be YYYY-MM') }),
  params: emptyObj,
});

export const addBlockSchema = z.object({
  body: z.object({ date: dateStr, slot: z.enum(Object.values(BLOCK_SLOTS)) }),
  query: emptyObj,
  params: emptyObj,
});

export const deleteBlockSchema = z.object({ body: emptyObj, query: emptyObj, params: idParams });