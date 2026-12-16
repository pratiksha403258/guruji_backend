// import dotenv from 'dotenv';
// import { z } from 'zod';

// dotenv.config();

// const schema = z.object({
//   NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
//   PORT: z.coerce.number().default(5000),
//   API_PREFIX: z.string().default('/api/v1'),
//   // Optional. Empty = use the address the client called (works on any LAN IP). Set it in production, e.g. https://api.yourdomain.com
//   PUBLIC_BASE_URL: z.string().trim().optional(),
//   TRUST_PROXY: z.coerce.number().default(0),

//   MONGO_URI: z.string().min(1, 'MONGO_URI required'),

//   JWT_ACCESS_SECRET: z.string().min(10),
//   JWT_REFRESH_SECRET: z.string().min(10),
//   JWT_ACCESS_EXPIRES: z.string().default('1d'),
//   JWT_REFRESH_EXPIRES: z.string().default('30d'),

//   OTP_MODE: z.enum(['static', 'msg91']).default('static'),
//   STATIC_OTP: z.string().regex(/^\d{4}$/, 'STATIC_OTP must be 4 digits').default('1234'),
//   // Start OTP of a booking (sent to the customer when the Guruji accepts). Separate from the login OTP above.
//   // Leave empty for a random 4-digit OTP per booking.
//   BOOKING_OTP_STATIC: z.string().regex(/^\d{4}$/, 'BOOKING_OTP_STATIC must be 4 digits').optional().or(z.literal('').transform(() => undefined)),
//   OTP_EXPIRY_MINUTES: z.coerce.number().default(10),
//   OTP_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().default(10),
//   OTP_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(3),
//   MSG91_AUTH_KEY: z.string().optional(),
//   MSG91_TEMPLATE_ID: z.string().optional(),
//   // Template for the SMS that carries the booking start OTP (separate from the login OTP template). Empty = no SMS.
//   MSG91_BOOKING_TEMPLATE_ID: z.string().trim().optional(),

//   PAYMENT_MODE: z.enum(['mock', 'razorpay']).default('mock'),
//   RAZORPAY_KEY_ID: z.string().optional(),
//   RAZORPAY_KEY_SECRET: z.string().optional(),
//   RAZORPAY_WEBHOOK_SECRET: z.string().optional(),

//   SLOT_LOCK_MINUTES: z.coerce.number().default(10),
//   UPLOAD_DIR: z.string().default('./uploads'),
//   FILE_URL_TTL_MINUTES: z.coerce.number().default(15),

//   ADMIN_PHONE: z.string().optional(), // used by `npm run seed`

//   CORS_ORIGINS: z.string().default('http://192.168.1.12:5173'),
// });

// const parsed = schema.safeParse(process.env);
// if (!parsed.success) {
//   console.error('❌ Invalid env config:');
//   console.error(parsed.error.flatten().fieldErrors);
//   process.exit(1);
// }

// const data = parsed.data;
// const isProd = data.NODE_ENV === 'production';

// // Hard stops: never boot production with dev shortcuts
// const problems = [];
// if (isProd && data.OTP_MODE === 'static') problems.push('OTP_MODE=static is not allowed in production');
// if (isProd && data.PAYMENT_MODE === 'mock') problems.push('PAYMENT_MODE=mock is not allowed in production');
// if (isProd && data.BOOKING_OTP_STATIC) problems.push('BOOKING_OTP_STATIC is not allowed in production');
// if (data.BOOKING_OTP_STATIC && data.BOOKING_OTP_STATIC === data.STATIC_OTP)
//   problems.push('BOOKING_OTP_STATIC must be different from STATIC_OTP (login OTP)');
// if (data.MSG91_BOOKING_TEMPLATE_ID && !data.MSG91_AUTH_KEY) problems.push('MSG91_AUTH_KEY is required when MSG91_BOOKING_TEMPLATE_ID is set');
// if (data.OTP_MODE === 'msg91' && (!data.MSG91_AUTH_KEY || !data.MSG91_TEMPLATE_ID))
//   problems.push('MSG91_AUTH_KEY and MSG91_TEMPLATE_ID are required when OTP_MODE=msg91');
// if (data.PAYMENT_MODE === 'razorpay' &&
//     (!data.RAZORPAY_KEY_ID || !data.RAZORPAY_KEY_SECRET || !data.RAZORPAY_WEBHOOK_SECRET))
//   problems.push('RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET are required when PAYMENT_MODE=razorpay');
// if (isProd && data.JWT_ACCESS_SECRET === data.JWT_REFRESH_SECRET)
//   problems.push('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must differ');
// if (problems.length) {
//   console.error('❌ Unsafe env config:\n - ' + problems.join('\n - '));
//   process.exit(1);
// }

// export const env = {
//   ...data,
//   corsOrigins: data.CORS_ORIGINS.split(',').map((s) => s.trim()),
//   isProd,
//   isDev: data.NODE_ENV === 'development',
//   isTest: data.NODE_ENV === 'test',
// };




import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(5000),
  API_PREFIX: z.string().default('/api/v1'),
  // Optional. Empty = use the address the client called (works on any LAN IP). Set it in production, e.g. https://api.yourdomain.com
  PUBLIC_BASE_URL: z.string().trim().optional(),
  TRUST_PROXY: z.coerce.number().default(0),

  MONGO_URI: z.string().min(1, 'MONGO_URI required'),

  JWT_ACCESS_SECRET: z.string().min(10),
  JWT_REFRESH_SECRET: z.string().min(10),
  JWT_ACCESS_EXPIRES: z.string().default('7d'),
  JWT_REFRESH_EXPIRES: z.string().default('30d'),

  OTP_MODE: z.enum(['static', 'msg91']).default('static'),
  STATIC_OTP: z.string().regex(/^\d{4}$/, 'STATIC_OTP must be 4 digits').default('1234'),
  OTP_EXPIRY_MINUTES: z.coerce.number().default(10),
  OTP_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().default(10),
  OTP_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(3),
  MSG91_AUTH_KEY: z.string().optional(),
  MSG91_TEMPLATE_ID: z.string().optional(),
  // Template for the SMS that carries the booking start OTP (separate from the login OTP template). Empty = no SMS.
  MSG91_BOOKING_TEMPLATE_ID: z.string().trim().optional(),

  PAYMENT_MODE: z.enum(['mock', 'razorpay']).default('mock'),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),

  SLOT_LOCK_MINUTES: z.coerce.number().default(10),
  UPLOAD_DIR: z.string().default('./uploads'),
  FILE_URL_TTL_MINUTES: z.coerce.number().default(15),

  ADMIN_PHONE: z.string().optional(), // used by `npm run seed`

  CORS_ORIGINS: z.string().default('http://192.168.1.12:5173'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('❌ Invalid env config:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const data = parsed.data;
const isProd = data.NODE_ENV === 'production';

// Hard stops: never boot production with dev shortcuts
const problems = [];
if (isProd && data.OTP_MODE === 'static') problems.push('OTP_MODE=static is not allowed in production');
if (isProd && data.PAYMENT_MODE === 'mock') problems.push('PAYMENT_MODE=mock is not allowed in production');
if (data.MSG91_BOOKING_TEMPLATE_ID && !data.MSG91_AUTH_KEY) problems.push('MSG91_AUTH_KEY is required when MSG91_BOOKING_TEMPLATE_ID is set');
if (data.OTP_MODE === 'msg91' && (!data.MSG91_AUTH_KEY || !data.MSG91_TEMPLATE_ID))
  problems.push('MSG91_AUTH_KEY and MSG91_TEMPLATE_ID are required when OTP_MODE=msg91');
if (data.PAYMENT_MODE === 'razorpay' &&
    (!data.RAZORPAY_KEY_ID || !data.RAZORPAY_KEY_SECRET || !data.RAZORPAY_WEBHOOK_SECRET))
  problems.push('RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET are required when PAYMENT_MODE=razorpay');
if (isProd && data.JWT_ACCESS_SECRET === data.JWT_REFRESH_SECRET)
  problems.push('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must differ');
if (problems.length) {
  console.error('❌ Unsafe env config:\n - ' + problems.join('\n - '));
  process.exit(1);
}

export const env = {
  ...data,
  corsOrigins: data.CORS_ORIGINS.split(',').map((s) => s.trim()),
  isProd,
  isDev: data.NODE_ENV === 'development',
  isTest: data.NODE_ENV === 'test',
};