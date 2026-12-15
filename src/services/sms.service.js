import { env } from '../config/env.js';

/**
 * SMS with the customer's start OTP, sent the moment the Guruji marks "arrived at the location".
 * Uses MSG91. Needs MSG91_AUTH_KEY and MSG91_BOOKING_TEMPLATE_ID in .env (a DLT-approved template that
 * contains ##OTP##). Without the template id nothing is sent (dev): the customer still sees the OTP in the app.
 * Never throws: a failed SMS must not undo the Guruji's confirmation.
 * Returns 'sent' | 'failed' | 'skipped'.
 */
export async function sendBookingOtpSms(phone, otp) {
  if (!env.MSG91_BOOKING_TEMPLATE_ID || !env.MSG91_AUTH_KEY) {
    if (process.env.NODE_ENV !== 'test') console.log(`[sms:skipped] booking OTP for ${phone} (set MSG91_BOOKING_TEMPLATE_ID to send real SMS)`);
    return 'skipped';
  }
  try {
    const qs = new URLSearchParams({
      template_id: env.MSG91_BOOKING_TEMPLATE_ID,
      mobile: phone.replace('+', ''),
      authkey: env.MSG91_AUTH_KEY,
      otp,
    });
    const res = await fetch(`https://control.msg91.com/api/v5/otp?${qs}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.type === 'error') {
      console.error('MSG91 booking OTP error', res.status, body);
      return 'failed';
    }
    return 'sent';
  } catch (err) {
    console.error('MSG91 booking OTP failed', err.message);
    return 'failed';
  }
}