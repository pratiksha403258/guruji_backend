// import { env } from '../config/env.js';
// import { OtpSession } from '../models/OtpSession.model.js';
// import { generateOtp, hashOtp, compareOtp } from '../utils/otp.js';
// import { normalizePhone } from '../utils/phone.js';
// import { ApiError } from '../utils/ApiError.js';
// import { User } from '../models/User.model.js';
// import { ROLES } from '../config/constants.js';

// async function sendViaMsg91(phone, otp) {
//   const qs = new URLSearchParams({
//     template_id: env.MSG91_TEMPLATE_ID,
//     mobile: phone.replace('+', ''),
//     authkey: env.MSG91_AUTH_KEY,
//     otp,
//     otp_expiry: String(env.OTP_EXPIRY_MINUTES),
//   });
//   const res = await fetch(`https://control.msg91.com/api/v5/otp?${qs}`, {
//     method: 'POST',
//     headers: { 'Content-Type': 'application/json' },
//     body: '{}',
//   });
//   const body = await res.json().catch(() => ({}));
//   if (!res.ok || body.type === 'error') {
//     console.error('MSG91 error', res.status, body);
//     throw ApiError.internal('Could not send OTP. Please try again');
//   }
// }

// /**
//  * Send OTP to a phone number.
//  * - Enforces rate limit (max N requests per window)
//  * - Invalidates previous unused OTPs
//  * - In 'static' mode: skips real SMS, always allows configured OTP
//  * - In 'msg91'/'twilio' mode: calls provider (implement sendViaProvider later)
//  */
// export async function sendOtp({ phone: rawPhone, role }) {
//   const phone = normalizePhone(rawPhone);
//   if (!phone) throw ApiError.badRequest('Invalid phone number. Use 10-digit Indian mobile.');

//   // Admin login is only for seeded admin accounts
//   if (role === ROLES.ADMIN) {
//     const admin = await User.exists({ phone, role: ROLES.ADMIN, is_active: true });
//     if (!admin) throw ApiError.forbidden('admin not register');
//   }

//   // Rate limit check
//   const windowStart = new Date(
//     Date.now() - env.OTP_RATE_LIMIT_WINDOW_MINUTES * 60 * 1000
//   );
//   const recentCount = await OtpSession.countDocuments({
//     phone,
//     role,
//     createdAt: { $gte: windowStart },
//   });

//   // if (recentCount >= env.OTP_RATE_LIMIT_MAX_REQUESTS) {
//   //   throw ApiError.tooMany(
//   //     `Too many OTP requests. Try again after ${env.OTP_RATE_LIMIT_WINDOW_MINUTES} minutes.`
//   //   );
//   // }

//   const otp = generateOtp();
//   const expires_at = new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000);

//   // Invalidate previous unused sessions for this phone+role
//   await OtpSession.updateMany({ phone, role, is_used: false }, { is_used: true });

//   const session = await OtpSession.create({
//     phone,
//     role,
//     otp_hash: hashOtp(otp),
//     expires_at,
//   });

//   if (env.OTP_MODE === 'static') {
//     console.log(`[DEV] OTP for ${phone} (${role}) = ${otp}`);
//   } else {
//     try {
//       await sendViaMsg91(phone, otp);
//     } catch (err) {
//       await OtpSession.deleteOne({ _id: session._id }); // do not count a failed send against the user
//       throw err;
//     }
//   }

//   return {
//     phone,
//     expires_in_seconds: env.OTP_EXPIRY_MINUTES * 60,
//     // Never expose OTP in production response:
//     dev_otp: env.OTP_MODE === 'static' ? otp : undefined,
//   };
// }

// export async function verifyOtp({ phone: rawPhone, otp, role }) {
//   const phone = normalizePhone(rawPhone);
//   if (!phone) throw ApiError.badRequest('Invalid phone number');

//   const query = { phone, role, is_used: false, expires_at: { $gt: new Date() } };

//   const session = await OtpSession.findOne(query).sort({ createdAt: -1 });
//   if (!session) throw ApiError.badRequest('OTP expired or not requested');

//   if (session.attempts >= 5) {
//     await OtpSession.updateOne({ _id: session._id }, { is_used: true });
//     throw ApiError.badRequest('Too many wrong attempts. Request new OTP.');
//   }

//   if (!compareOtp(otp, session.otp_hash)) {
//     await OtpSession.updateOne({ _id: session._id }, { $inc: { attempts: 1 } });
//     throw ApiError.badRequest('Incorrect OTP');
//   }

//   await OtpSession.updateOne({ _id: session._id }, { is_used: true });

//   return { phone, role: session.role };
// }


import { env } from '../config/env.js';
import { OtpSession } from '../models/OtpSession.model.js';
import { generateOtp, hashOtp, compareOtp } from '../utils/otp.js';
import { normalizePhone } from '../utils/phone.js';
import { ApiError } from '../utils/ApiError.js';
import { User } from '../models/User.model.js';
import { ROLES } from '../config/constants.js';

async function sendViaMsg91(phone, otp) {
  const qs = new URLSearchParams({
    template_id: env.MSG91_TEMPLATE_ID,
    mobile: phone.replace('+', ''),
    authkey: env.MSG91_AUTH_KEY,
    otp,
    otp_expiry: String(env.OTP_EXPIRY_MINUTES),
  });
  const res = await fetch(`https://control.msg91.com/api/v5/otp?${qs}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.type === 'error') {
    console.error('MSG91 error', res.status, body);
    throw ApiError.internal('Could not send OTP. Please try again');
  }
}

/**
 * Send OTP to a phone number.
 * - Enforces rate limit (max N requests per window)
 * - Invalidates previous unused OTPs
 * - In 'static' mode: skips real SMS, always allows configured OTP
 * - In 'msg91'/'twilio' mode: calls provider (implement sendViaProvider later)
 */
export async function sendOtp({ phone: rawPhone, role }) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw ApiError.badRequest('Invalid phone number. Use 10-digit Indian mobile.');

  // Admin login is only for seeded admin accounts
  if (role === ROLES.ADMIN) {
    const admin = await User.exists({ phone, role: ROLES.ADMIN, is_active: true });
    if (!admin) throw ApiError.forbidden('admin not register');
  }

  // Rate limit check
  const windowStart = new Date(
    Date.now() - env.OTP_RATE_LIMIT_WINDOW_MINUTES * 60 * 1000
  );
  const recentCount = await OtpSession.countDocuments({
    phone,
    role,
    createdAt: { $gte: windowStart },
  });

  // Only enforced when a real SMS is sent (msg91): protects your SMS bill from OTP bombing.
  // In static/dev mode no SMS is sent, so developers and tests can request OTPs freely.
  if (env.OTP_MODE !== 'static' && recentCount >= env.OTP_RATE_LIMIT_MAX_REQUESTS) {
    throw ApiError.tooMany(
      `Too many OTP requests. Try again after ${env.OTP_RATE_LIMIT_WINDOW_MINUTES} minutes.`
    );
  }

  const otp = generateOtp();
  const expires_at = new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000);

  // Invalidate previous unused sessions for this phone+role
  await OtpSession.updateMany({ phone, role, is_used: false }, { is_used: true });

  const session = await OtpSession.create({
    phone,
    role,
    otp_hash: hashOtp(otp),
    expires_at,
  });

  if (env.OTP_MODE === 'static') {
    console.log(`[DEV] OTP for ${phone} (${role}) = ${otp}`);
  } else {
    try {
      await sendViaMsg91(phone, otp);
    } catch (err) {
      await OtpSession.deleteOne({ _id: session._id }); // do not count a failed send against the user
      throw err;
    }
  }

  return {
    phone,
    expires_in_seconds: env.OTP_EXPIRY_MINUTES * 60,
    // Never expose OTP in production response:
    dev_otp: env.OTP_MODE === 'static' ? otp : undefined,
  };
}

export async function verifyOtp({ phone: rawPhone, otp, role }) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw ApiError.badRequest('Invalid phone number');

  const query = { phone, role, is_used: false, expires_at: { $gt: new Date() } };

  const session = await OtpSession.findOne(query).sort({ createdAt: -1 });
  if (!session) throw ApiError.badRequest('OTP expired or not requested');

  if (session.attempts >= 5) {
    await OtpSession.updateOne({ _id: session._id }, { is_used: true });
    throw ApiError.badRequest('Too many wrong attempts. Request new OTP.');
  }

  if (!compareOtp(otp, session.otp_hash)) {
    await OtpSession.updateOne({ _id: session._id }, { $inc: { attempts: 1 } });
    throw ApiError.badRequest('Incorrect OTP');
  }

  await OtpSession.updateOne({ _id: session._id }, { is_used: true });

  return { phone, role: session.role };
}