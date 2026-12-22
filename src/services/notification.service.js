// import { User } from '../models/User.model.js';

// /**
//  * Push / WhatsApp hook. Every business event calls notify(); plug FCM + WhatsApp in here later.
//  * Failures must never break the API call that triggered them.
//  */
// export async function notify(userId, { title, body, data = {} }) {
//   try {
//     const user = await User.findById(userId).select('fcm_token phone').lean();
//     if (!user) return;
//     // TODO: send via firebase-admin using user.fcm_token, and WhatsApp via provider API
//     if (process.env.NODE_ENV !== 'test') console.log(`[notify] -> ${userId}: ${title} | ${body}`, data);
//   } catch (err) {
//     console.error('notify failed', err.message);
//   }
// }


import { User } from '../models/User.model.js';
import { indianDatesInText } from '../utils/date.js';

/**
 * Push / WhatsApp hook. Every business event calls notify(); plug FCM + WhatsApp in here later.
 * Failures must never break the API call that triggered them.
 */
export async function notify(userId, { title, body, data = {} }) {
  title = indianDatesInText(title); // dates in messages read as 31-12-2026
  body = indianDatesInText(body);
  try {
    const user = await User.findById(userId).select('fcm_token phone').lean();
    if (!user) return;
    // TODO: send via firebase-admin using user.fcm_token, and WhatsApp via provider API
    if (process.env.NODE_ENV !== 'test') console.log(`[notify] -> ${userId}: ${title} | ${body}`, data);
  } catch (err) {
    console.error('notify failed', err.message);
  }
}