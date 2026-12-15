// import { z } from 'zod';
// import { KYC_STATUS, BOOKING_STATUS } from '../config/constants.js';
// import { objectId, dateStr, emptyObj, idParams, pageQuery } from './common.js';

// export const updateSettingsSchema = z.object({
//   body: z
//     .object({
//       is_subscription_enabled: z.boolean().optional(),
//       free_trial_days: z.number().int().min(0).max(730).optional(),
//       convenience_fee: z.number().int().min(0).max(5000).optional(),
//       advance_token: z.number().int().min(0).max(100000).optional(),
//       plans: z
//         .array(
//           z.object({
//             code: z.string().trim().min(1).max(30),
//             name: z.string().trim().min(1).max(60),
//             price: z.number().int().min(0),
//             duration_days: z.number().int().min(1).max(730),
//             is_featured: z.boolean().optional().default(false),
//           })
//         )
//         .max(10)
//         .optional(),
//     })
//     .refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
//   query: emptyObj,
//   params: emptyObj,
// });

// export const listGurujisSchema = z.object({
//   body: emptyObj,
//   query: z.object({
//     kyc_status: z.enum(Object.values(KYC_STATUS)).optional(),
//     q: z.string().trim().max(60).optional(),
//     ...pageQuery,
//   }),
//   params: emptyObj,
// });

// export const gurujiIdSchema = z.object({ body: emptyObj, query: emptyObj, params: idParams });

// export const kycDecisionSchema = z.object({
//   body: z
//     .object({
//       status: z.enum([KYC_STATUS.VERIFIED, KYC_STATUS.REJECTED]),
//       reason: z.string().trim().min(3).max(300).optional(),
//     })
//     .refine((b) => b.status !== KYC_STATUS.REJECTED || b.reason, { message: 'A reason is required to reject', path: ['reason'] }),
//   query: emptyObj,
//   params: idParams,
// });

// export const adminBookingsSchema = z.object({
//   body: emptyObj,
//   query: z.object({
//     status: z.enum(Object.values(BOOKING_STATUS)).optional(),
//     date: dateStr.optional(),
//     guruji_id: objectId.optional(),
//     needs_reassignment: z.enum(['true', 'false']).optional(),
//     ...pageQuery,
//   }),
//   params: emptyObj,
// });

// export const reassignSchema = z.object({
//   body: z.object({ guruji_id: objectId, reason: z.string().trim().max(300).optional() }),
//   query: emptyObj,
//   params: idParams,
// });

import { z } from 'zod';
import { KYC_STATUS, BOOKING_STATUS } from '../config/constants.js';
import { objectId, dateStr, emptyObj, idParams, pageQuery } from './common.js';

export const updateSettingsSchema = z.object({
  body: z
    .object({
      is_subscription_enabled: z.boolean().optional(),
      free_trial_days: z.number().int().min(0).max(730).optional(),
      convenience_fee: z.number().int().min(0).max(5000).optional(),
      advance_token: z.number().int().min(0).max(100000).optional(),
    })
    .refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
  query: emptyObj,
  params: emptyObj,
});

export const listGurujisSchema = z.object({
  body: emptyObj,
  query: z.object({
    kyc_status: z.enum(Object.values(KYC_STATUS)).optional(),
    q: z.string().trim().max(60).optional(),
    ...pageQuery,
  }),
  params: emptyObj,
});

export const gurujiIdSchema = z.object({ body: emptyObj, query: emptyObj, params: idParams });

export const kycDecisionSchema = z.object({
  body: z
    .object({
      status: z.enum([KYC_STATUS.VERIFIED, KYC_STATUS.REJECTED]),
      reason: z.string().trim().min(3).max(300).optional(),
    })
    .refine((b) => b.status !== KYC_STATUS.REJECTED || b.reason, { message: 'A reason is required to reject', path: ['reason'] }),
  query: emptyObj,
  params: idParams,
});

export const adminBookingsSchema = z.object({
  body: emptyObj,
  query: z.object({
    status: z.enum(Object.values(BOOKING_STATUS)).optional(),
    date: dateStr.optional(),
    guruji_id: objectId.optional(),
    needs_reassignment: z.enum(['true', 'false']).optional(),
    q: z.string().trim().min(1).max(100).optional(), // name, phone, pooja, area, address, booking id, status or a date like "11 dec"
    ...pageQuery,
  }),
  params: emptyObj,
});

export const reassignSchema = z.object({
  body: z.object({ guruji_id: objectId, reason: z.string().trim().max(300).optional() }),
  query: emptyObj,
  params: idParams,
});