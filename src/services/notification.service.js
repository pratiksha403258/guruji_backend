import { User } from '../models/User.model.js';
import { messaging } from '../config/firebase.js';
import { indianDatesInText } from '../utils/date.js';

const DEAD_TOKEN = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'];

/** Push hook for every business event. A failure here never breaks the API call. */
export async function notify(userId, { title, body, data = {} }) {
  title = indianDatesInText(title);
  body = indianDatesInText(body);
  let token;
  try {
    const user = await User.findById(userId).select('fcm_token').lean();
    token = user?.fcm_token;
    if (!token || !messaging) {
      console.log(`[notify skipped] ${userId}: ${title} (${token ? 'firebase off' : 'no fcm_token'})`);
      return;
    }
    await messaging.send({
      token,
      notification: { title, body },
      // FCM data values must all be strings
      data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])),
      android: { priority: 'high', notification: { channelId: 'bookings', sound: 'default' } },
      apns: { payload: { aps: { sound: 'default' } } },
    });
    console.log(`[notify sent] ${userId}: ${title}`);
  } catch (err) {
    if (DEAD_TOKEN.includes(err.code)) {
      await User.updateOne({ _id: userId, fcm_token: token }, { $set: { fcm_token: null } });
    }
    console.error('notify failed', err.code || err.message);
  }
}