import { User } from '../models/User.model.js';
import { Notification } from '../models/Notification.model.js';
import { messaging } from '../config/firebase.js';
import { indianDatesInText } from '../utils/date.js';

const DEAD_TOKEN = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'];

/** Saves to the in-app inbox and sends an FCM push. Never breaks the calling API. */
export async function notify(userId, { title, body, data = {} }) {
  title = indianDatesInText(title);
  body = indianDatesInText(body);
  let token;
  try {
    const user = await User.findById(userId).select('fcm_token').lean();
    if (!user) return;
    await Notification.create({ user_id: userId, title, body, data });

    token = user.fcm_token;
    if (!token || !messaging) {
      console.log(`[notify skipped] ${userId}: ${title} (${token ? 'firebase off' : 'no fcm_token'})`);
      return;
    }
    await messaging.send({
      token,
      notification: { title, body },
      data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])),
      android: { priority: 'high', notification: { channelId: 'bookings', sound: 'default' } },
      apns: { payload: { aps: { sound: 'default' } } },
    });
    console.log(`[notify sent] ${userId}: ${title}`);
  } catch (err) {
    if (DEAD_TOKEN.includes(err.code)) {
      await User.updateOne({ _id: userId, fcm_token: token }, { $set: { fcm_token: null } });
    }
    console.error('notify failed', err.code, err.message, {
      userId: String(userId),
      tokenStart: token?.slice(0, 15),
      tokenLength: token?.length,
      dataKeys: Object.keys(data),
    });
  }
}