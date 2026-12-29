import { User } from '../models/User.model.js';
import { indianDatesInText } from '../utils/date.js';

/**
 * Push / WhatsApp hook. Every business event calls notify(); plug FCM + WhatsApp in here later.
 * Failures must never break the API call that triggered them.
 */
export async function notify(userId, { title, body, data = {} }) {
  title = indianDatesInText(title);
  body = indianDatesInText(body);
  let token;
  try {
    const user = await User.findById(userId).select('fcm_token phone').lean();
    if (!user) return;
    // TODO: send via firebase-admin using user.fcm_token, and WhatsApp via provider API
    if (process.env.NODE_ENV !== 'test') console.log(`[notify] -> ${userId}: ${title} | ${body}`, data);
  } catch (err) {
    if (DEAD_TOKEN.includes(err.code)) {
      await User.updateOne({ _id: userId, fcm_token: token }, { $set: { fcm_token: null } });
    }
    console.error('notify failed', err.code || err.message);
  }
}
