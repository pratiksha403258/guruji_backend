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
//     pay_advance: z.boolean().optional().default(true),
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

// // One endpoint for the Guruji's answer: { status: "CONFIRMED" } or { status: "DENIED", reason? }
// export const respondSchema = z.object({
//   body: z.object({
//     status: z.enum([BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.DENIED], {
//       errorMap: () => ({ message: 'status must be CONFIRMED or DENIED' }),
//     }),
//     reason: z.string().trim().max(300).optional(),
//   }),
//   query: emptyObj,
//   params: idParams,
// });

// // "Have you arrived at the location?" -> { arrived: true | false }
// export const arrivedSchema = z.object({
//   body: z.object({ arrived: z.boolean({ required_error: 'arrived (true/false) is required', invalid_type_error: 'arrived must be true or false' }) }),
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
import { SLOTS, BOOKING_STATUS, PAYMENT_METHOD } from '../config/constants.js';
import { objectId, dateStr, emptyObj, idParams, pageQuery } from './common.js';

// The app may spell the choice in many ways ("cash_on_delivery", "Cash On Delivery", "cod", "pay later", "razorpay"...).
// Normalise them to the two real values; anything else is rejected with a clear message.
const COD_WORDS = ['cod', 'cash', 'cash_on_delivery', 'cashondelivery', 'cash_after_service', 'pay_later', 'paylater', 'pay_after_pooja', 'offline'];
const ONLINE_WORDS = ['online', 'pay_online', 'pay_now', 'paynow', 'razorpay', 'upi', 'card', 'netbanking'];
export const normalizePaymentMethod = (v) => {
  if (typeof v !== 'string') return v;
  const k = v.trim().toLowerCase().replace(/[\s\-]+/g, '_');
  if (COD_WORDS.includes(k)) return PAYMENT_METHOD.COD;
  if (ONLINE_WORDS.includes(k)) return PAYMENT_METHOD.ONLINE;
  return v;
};
const paymentMethodField = z.preprocess(
  normalizePaymentMethod,
  z.enum(Object.values(PAYMENT_METHOD), { errorMap: () => ({ message: 'payment_method must be ONLINE or COD (cash on delivery)' }) }).optional()
);

export const createBookingSchema = z.object({
  body: z.object({
    guruji_id: objectId,
    pooja_id: objectId,
    locality_id: objectId,
    date: dateStr,
    slot: z.enum(Object.values(SLOTS)),
    time: z.string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be in HH:mm format"),
    with_samagri: z.boolean(),
    address: z.object({
      line: z.string().trim().min(5, 'Enter the full address').max(300),
      landmark: z.string().trim().max(120).optional().default(''),
      pincode: z.string().regex(/^\d{6}$/, 'Pincode must be 6 digits').optional().default(''),
      lat: z.number().min(-90).max(90).nullable().optional(),
      lng: z.number().min(-180).max(180).nullable().optional(),
    }),
    notes: z.string().trim().max(500).optional().default(''),
    // Legacy flag kept for the existing app: pay_advance=false = "pay later" (COD, nothing charged online).
    // The normal way to choose COD or ONLINE is on POST /bookings/:id/verify-payment. No default, so "not sent" is distinguishable.
    pay_advance: z.boolean().optional(),
  }),
  query: emptyObj,
  params: emptyObj,
});

// The two choices on the payment screen:
//   { payment_method: 'COD' }                                                          -> pay the Guruji in cash, nothing online
//   { payment_method: 'ONLINE', razorpay_order_id, razorpay_payment_id, razorpay_signature }
// An old app that sends only the three razorpay_* fields is treated as ONLINE.
export const verifyPaymentSchema = z.object({
  body: z
    .object({
      payment_method: paymentMethodField,
      razorpay_order_id: z.string().min(5).max(100).optional(),
      razorpay_payment_id: z.string().min(3).max(100).optional(),
      razorpay_signature: z.string().min(3).max(200).optional(),
    })
    .superRefine((b, ctx) => {
      const method = b.payment_method ?? (b.razorpay_order_id ? PAYMENT_METHOD.ONLINE : null);
      if (!method) {
        ctx.addIssue({ code: 'custom', path: ['payment_method'], message: 'Choose a payment method: ONLINE or COD' });
        return;
      }
      if (method === PAYMENT_METHOD.ONLINE) {
        for (const k of ['razorpay_order_id', 'razorpay_payment_id', 'razorpay_signature'])
          if (!b[k]) ctx.addIssue({ code: 'custom', path: [k], message: `${k} is required for an online payment` });
      }
    })
    .transform((b) => {
      const method = b.payment_method ?? PAYMENT_METHOD.ONLINE;
      // for COD the gateway fields are meaningless, drop them
      return method === PAYMENT_METHOD.COD ? { payment_method: method } : { ...b, payment_method: method };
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
    otp: z.string().trim().regex(/^\d{4}$/, 'OTP must be 4 digits'),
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