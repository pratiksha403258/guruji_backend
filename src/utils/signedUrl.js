// import crypto from 'crypto';
// import { env } from '../config/env.js';

// const sign = (name, exp) =>
//   crypto.createHmac('sha256', env.JWT_ACCESS_SECRET).update(`${name}.${exp}`).digest('hex');

// /** Short-lived signed URL for a private KYC file (usable directly in <img>) */
// export const signKycUrl = (name) => {
//   if (!name) return null;
//   const exp = Date.now() + env.FILE_URL_TTL_MINUTES * 60 * 1000;
//   return `${env.PUBLIC_BASE_URL}${env.API_PREFIX}/files/kyc/${name}?exp=${exp}&sig=${sign(name, exp)}`;
// };

// export const verifyKycSignature = (name, exp, sig) => {
//   if (!name || !exp || !sig || Number(exp) < Date.now()) return false;
//   const expected = Buffer.from(sign(name, exp));
//   const given = Buffer.from(String(sig));
//   return expected.length === given.length && crypto.timingSafeEqual(expected, given);
// };

import crypto from 'crypto';
import { env } from '../config/env.js';
import { publicBaseUrl } from './baseUrl.js';

const sign = (name, exp) =>
  crypto.createHmac('sha256', env.JWT_ACCESS_SECRET).update(`${name}.${exp}`).digest('hex');

/** Short-lived signed URL for a private KYC file (usable directly in <img>) */
export const signKycUrl = (name) => {
  if (!name) return null;
  const exp = Date.now() + env.FILE_URL_TTL_MINUTES * 60 * 1000;
  return `${publicBaseUrl()}${env.API_PREFIX}/files/kyc/${name}?exp=${exp}&sig=${sign(name, exp)}`;
};

export const verifyKycSignature = (name, exp, sig) => {
  if (!name || !exp || !sig || Number(exp) < Date.now()) return false;
  const expected = Buffer.from(sign(name, exp));
  const given = Buffer.from(String(sig));
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
};