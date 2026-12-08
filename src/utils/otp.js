import crypto from 'crypto';
import { env } from '../config/env.js';

export const generateOtp = () => {
  if (env.OTP_MODE === 'static') return env.STATIC_OTP;
  return String(crypto.randomInt(1000, 10000));
};

export const hashOtp = (otp) =>
  crypto.createHash('sha256').update(otp + env.JWT_ACCESS_SECRET).digest('hex');

export const compareOtp = (otp, hash) => {
  const a = Buffer.from(hashOtp(String(otp)));
  const b = Buffer.from(hash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
