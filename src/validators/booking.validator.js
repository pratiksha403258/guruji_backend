// import { z } from 'zod';
// import { SLOTS, BOOKING_STATUS } from '../config/constants.js';
// import { objectId, dateStr, emptyObj, idParams, pageQuery } from './common.js';

// export const createBookingSchema = z.object({
//   body: z.object({
//     guruji_id: objectId,
//     pooja_id: objectId,
//     locality_id: objectId,
//     date: dateStr,
//     slot: z.enum(Object.values(SLOTS)),
//     with_samagri: z.boolean(),
//     address: z.object({
//       line: z.string().trim().min(5, 'Enter the full address').max(300),
//       landmark: z.string().trim().max(120).optional().default(''),
//       pincode: z.string().regex(/^\d{6}$/, 'Pincode must be 6 digits').optional().default(''),
//       lat: z.number().min(-90).max(90).nullable().optional(),
//       lng: z.number().min(-180).max(180).nullable().optional(),
//     }),
//     notes: z.string().trim().max(500).optional().default(''),
//   }),
//   query: emptyObj,
//   params: emptyObj,
// });

// export const verifyPaymentSchema = z.object({
//   body: z.object({
//     razorpay_order_id: z.string().min(5).max(100),
//     razorpay_payment_id: z.string().min(3).max(100),
//     razorpay_signature: z.string().min(3).max(200),
//   }),
//   query: emptyObj,
//   params: idParams,
// });

// export const listBookingsSchema = z.object({
//   body: emptyObj,
//   query: z.object({ status: z.enum(Object.values(BOOKING_STATUS)).optional(), ...pageQuery }),
//   params: emptyObj,
// });

// export const bookingIdSchema = z.object({ body: emptyObj, query: emptyObj, params: idParams });

// export const cancelSchema = z.object({
//   body: z.object({ reason: z.string().trim().max(300).optional() }).optional().default({}),
//   query: emptyObj,
//   params: idParams,
// });

// export const startSchema = z.object({
//   body: z.object({
//     otp: z.string().regex(/^\d{4}$/, 'OTP must be 4 digits'),
//     started_at: z.string().datetime().optional(), // set by the app when it verified offline
//   }),
//   query: emptyObj,
//   params: idParams,
// });

// export const reviewSchema = z.object({
//   body: z.object({
//     rating: z.number().int().min(1).max(5),
//     comment: z.string().trim().max(500).optional(),
//   }),
//   query: emptyObj,
//   params: idParams,
// });





import { z } from 'zod';
import { SLOTS, BOOKING_STATUS } from '../config/constants.js';
import { objectId, dateStr, emptyObj, idParams, pageQuery } from './common.js';

export const createBookingSchema = z.object({
  body: z.object({
    guruji_id: objectId,
    pooja_id: objectId,
    locality_id: objectId,
    date: dateStr,
    slot: z.enum(Object.values(SLOTS)),
    with_samagri: z.boolean(),
    address: z.object({
      line: z.string().trim().min(5, 'Enter the full address').max(300),
      landmark: z.string().trim().max(120).optional().default(''),
      pincode: z.string().regex(/^\d{6}$/, 'Pincode must be 6 digits').optional().default(''),
      lat: z.number().min(-90).max(90).nullable().optional(),
      lng: z.number().min(-180).max(180).nullable().optional(),
    }),
    notes: z.string().trim().max(500).optional().default(''),
    pay_advance: z.boolean().optional().default(true),
  }),
  query: emptyObj,
  params: emptyObj,
});

export const verifyPaymentSchema = z.object({
  body: z.object({
    razorpay_order_id: z.string().min(5).max(100),
    razorpay_payment_id: z.string().min(3).max(100),
    razorpay_signature: z.string().min(3).max(200),
  }),
  query: emptyObj,
  params: idParams,
});

export const listBookingsSchema = z.object({
  body: emptyObj,
  query: z.object({ status: z.enum(Object.values(BOOKING_STATUS)).optional(), ...pageQuery }),
  params: emptyObj,
});

export const bookingIdSchema = z.object({ body: emptyObj, query: emptyObj, params: idParams });

export const cancelSchema = z.object({
  body: z.object({ reason: z.string().trim().max(300).optional() }).optional().default({}),
  query: emptyObj,
  params: idParams,
});

// One endpoint for the Guruji's answer: { status: "CONFIRMED" } or { status: "DENIED", reason? }
export const respondSchema = z.object({
  body: z.object({
    status: z.enum([BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.DENIED], {
      errorMap: () => ({ message: 'status must be CONFIRMED or DENIED' }),
    }),
    reason: z.string().trim().max(300).optional(),
  }),
  query: emptyObj,
  params: idParams,
});

// "Have you arrived at the location?" -> { arrived: true | false }
export const arrivedSchema = z.object({
  body: z.object({ arrived: z.boolean({ required_error: 'arrived (true/false) is required', invalid_type_error: 'arrived must be true or false' }) }),
  query: emptyObj,
  params: idParams,
});

export const startSchema = z.object({
  body: z.object({
    otp: z.string().regex(/^\d{4}$/, 'OTP must be 4 digits'),
    started_at: z.string().datetime().optional(), // set by the app when it verified offline
  }),
  query: emptyObj,
  params: idParams,
});

export const reviewSchema = z.object({
  body: z.object({
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(500).optional(),
  }),
  query: emptyObj,
  params: idParams,
});