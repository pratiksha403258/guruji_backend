import { User } from '../models/User.model.js';
import { Notification } from '../models/Notification.model.js';
import { indianDatesInText } from '../utils/date.js';

let messaging; // undefined = not tried yet, null = not configured
async function getPush() {
  if (messaging !== undefined) return messaging;
  messaging = null;
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) return messaging;
  try {
    const { initializeApp, cert } = await import('firebase-admin/app');
    const { getMessaging } = await import('firebase-admin/messaging');
    initializeApp({ credential: cert(process.env.FIREBASE_SERVICE_ACCOUNT) });
    messaging = getMessaging();
  } catch (err) {
    console.error('firebase init failed', err.message);
  }
  return messaging;
}

/** Saves to the in-app inbox and sends an FCM push. Never breaks the calling API. */
export async function notify(userId, { title, body, data = {} }) {
  title = indianDatesInText(title);
  body = indianDatesInText(body);
  try {
    const user = await User.findById(userId).select('fcm_token').lean();
    if (!user) return;
    await Notification.create({ user_id: userId, title, body, data });
    const push = await getPush();
    if (!push || !user.fcm_token) return;
    await push.send({
      token: user.fcm_token,
      notification: { title, body },
      data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])), // FCM needs strings
      android: { priority: 'high' },
    });
  } catch (err) {
    console.error('notify failed', err.message);
  }
}
