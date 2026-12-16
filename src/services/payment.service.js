// import crypto from 'crypto';
// import { env } from '../config/env.js';
// import { Payment } from '../models/Payment.model.js';
// import { ApiError } from '../utils/ApiError.js';

// const MOCK = env.PAYMENT_MODE === 'mock';
// export const MOCK_SIGNATURE = 'mock_signature';

// const rzp = async (path, body) => {
//   const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
//   const res = await fetch(`https://api.razorpay.com/v1${path}`, {
//     method: 'POST',
//     headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
//     body: JSON.stringify(body),
//   });
//   const json = await res.json().catch(() => ({}));
//   if (!res.ok) {
//     console.error('Razorpay error', res.status, json);
//     throw ApiError.internal('Payment gateway error. Please try again');
//   }
//   return json;
// };

// /** Create a gateway order for the online part of the booking (amount in rupees) */
// export async function createOrder({ booking, amount }) {
//   let order;
//   if (MOCK) {
//     order = { id: `order_mock_${crypto.randomBytes(8).toString('hex')}`, amount: amount * 100, currency: 'INR' };
//   } else {
//     order = await rzp('/orders', {
//       amount: amount * 100, // paise
//       currency: 'INR',
//       receipt: String(booking._id),
//       notes: { booking_id: String(booking._id) },
//     });
//   }
//   await Payment.create({
//     booking_id: booking._id,
//     user_id: booking.user_id,
//     type: 'ORDER',
//     provider: MOCK ? 'mock' : 'razorpay',
//     order_id: order.id,
//     amount,
//     status: 'CREATED',
//   });
//   return {
//     provider: MOCK ? 'mock' : 'razorpay',
//     key_id: MOCK ? 'rzp_mock' : env.RAZORPAY_KEY_ID,
//     order_id: order.id,
//     amount: order.amount, // paise, as the Razorpay SDK expects
//     currency: order.currency,
//   };
// }

// /** Verify checkout signature returned by the app after payment */
// export function verifyCheckoutSignature({ order_id, payment_id, signature }) {
//   if (MOCK) return signature === MOCK_SIGNATURE;
//   const expected = crypto.createHmac('sha256', env.RAZORPAY_KEY_SECRET).update(`${order_id}|${payment_id}`).digest('hex');
//   return safeEqual(expected, signature);
// }

// /** Verify X-Razorpay-Signature of a webhook using the RAW request body */
// export function verifyWebhookSignature(rawBody, signature) {
//   if (MOCK) return true;
//   if (!rawBody || !signature) return false;
//   const expected = crypto.createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest('hex');
//   return safeEqual(expected, signature);
// }

// const safeEqual = (a, b) => {
//   const x = Buffer.from(String(a));
//   const y = Buffer.from(String(b ?? ''));
//   return x.length === y.length && crypto.timingSafeEqual(x, y);
// };

// /** Refund `amount` rupees of a captured payment. Never throws: returns { ok, refund_id } */
// export async function refund({ booking, amount, note }) {
//   if (!amount || amount <= 0) return { ok: true, refund_id: null, amount: 0 };
//   const paymentId = booking.payment.payment_id;
//   try {
//     let refundId;
//     if (MOCK) {
//       refundId = `rfnd_mock_${crypto.randomBytes(6).toString('hex')}`;
//     } else {
//       const r = await rzp(`/payments/${paymentId}/refund`, {
//         amount: amount * 100,
//         notes: { booking_id: String(booking._id), reason: note || '' },
//       });
//       refundId = r.id;
//     }
//     await Payment.create({
//       booking_id: booking._id,
//       user_id: booking.user_id,
//       type: 'REFUND',
//       provider: MOCK ? 'mock' : 'razorpay',
//       order_id: booking.payment.order_id,
//       payment_id: paymentId,
//       refund_id: refundId,
//       amount,
//       status: 'REFUNDED',
//       note,
//     });
//     return { ok: true, refund_id: refundId, amount };
//   } catch (err) {
//     await Payment.create({
//       booking_id: booking._id,
//       user_id: booking.user_id,
//       type: 'REFUND',
//       provider: MOCK ? 'mock' : 'razorpay',
//       order_id: booking.payment.order_id,
//       payment_id: paymentId,
//       amount,
//       status: 'FAILED',
//       note: `${note || ''} | ${err.message}`,
//     }).catch(() => {});
//     return { ok: false, refund_id: null, amount: 0 };
//   }
// }

// export const logPayment = (data) => Payment.create(data);



import crypto from 'crypto';
import { env } from '../config/env.js';
import { Payment } from '../models/Payment.model.js';
import { ApiError } from '../utils/ApiError.js';

const MOCK = env.PAYMENT_MODE === 'mock';
export const MOCK_SIGNATURE = 'mock_signature';

const rzp = async (path, body) => {
  const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('Razorpay error', res.status, json);
    throw ApiError.internal('Payment gateway error. Please try again');
  }
  return json;
};

/** Create a gateway order for the online part of the booking (amount in rupees) */
export async function createOrder({ booking, amount }) {
  let order;
  if (MOCK) {
    order = { id: `order_mock_${crypto.randomBytes(8).toString('hex')}`, amount: amount * 100, currency: 'INR' };
  } else {
    order = await rzp('/orders', {
      amount: amount * 100, // paise
      currency: 'INR',
      receipt: String(booking._id),
      notes: { booking_id: String(booking._id) },
    });
  }
  await Payment.create({
    booking_id: booking._id,
    user_id: booking.user_id,
    type: 'ORDER',
    provider: MOCK ? 'mock' : 'razorpay',
    order_id: order.id,
    amount,
    status: 'CREATED',
  });
  return {
    provider: MOCK ? 'mock' : 'razorpay',
    key_id: MOCK ? 'rzp_mock' : env.RAZORPAY_KEY_ID,
    order_id: order.id,
    amount: order.amount, // paise, as the Razorpay SDK expects
    currency: order.currency,
  };
}

/** Create a gateway order for a Guruji's subscription plan (amount in rupees) */
export async function createSubscriptionOrder({ subscription, amount }) {
  let order;
  if (MOCK) {
    order = { id: `order_mock_${crypto.randomBytes(8).toString('hex')}`, amount: Math.round(amount * 100), currency: 'INR' };
  } else {
    order = await rzp('/orders', {
      amount: Math.round(amount * 100),
      currency: 'INR',
      receipt: `sub_${subscription._id}`,
      notes: { subscription_id: String(subscription._id) },
    });
  }
  await Payment.create({
    subscription_id: subscription._id,
    user_id: subscription.guruji_id,
    type: 'ORDER',
    provider: MOCK ? 'mock' : 'razorpay',
    order_id: order.id,
    amount,
    status: 'CREATED',
  });
  return {
    provider: MOCK ? 'mock' : 'razorpay',
    key_id: MOCK ? 'rzp_mock' : env.RAZORPAY_KEY_ID,
    order_id: order.id,
    amount: order.amount, // paise, as the Razorpay SDK expects
    currency: order.currency,
  };
}

/** Verify checkout signature returned by the app after payment */
export function verifyCheckoutSignature({ order_id, payment_id, signature }) {
  if (MOCK) return signature === MOCK_SIGNATURE;
  const expected = crypto.createHmac('sha256', env.RAZORPAY_KEY_SECRET).update(`${order_id}|${payment_id}`).digest('hex');
  return safeEqual(expected, signature);
}

/** Verify X-Razorpay-Signature of a webhook using the RAW request body */
export function verifyWebhookSignature(rawBody, signature) {
  if (MOCK) return true;
  if (!rawBody || !signature) return false;
  const expected = crypto.createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest('hex');
  return safeEqual(expected, signature);
}

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b ?? ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** Refund `amount` rupees of a captured payment. Never throws: returns { ok, refund_id } */
export async function refund({ booking, amount, note }) {
  if (!amount || amount <= 0) return { ok: true, refund_id: null, amount: 0 };
  const paymentId = booking.payment.payment_id;
  try {
    let refundId;
    if (MOCK) {
      refundId = `rfnd_mock_${crypto.randomBytes(6).toString('hex')}`;
    } else {
      const r = await rzp(`/payments/${paymentId}/refund`, {
        amount: amount * 100,
        notes: { booking_id: String(booking._id), reason: note || '' },
      });
      refundId = r.id;
    }
    await Payment.create({
      booking_id: booking._id,
      user_id: booking.user_id,
      type: 'REFUND',
      provider: MOCK ? 'mock' : 'razorpay',
      order_id: booking.payment.order_id,
      payment_id: paymentId,
      refund_id: refundId,
      amount,
      status: 'REFUNDED',
      note,
    });
    return { ok: true, refund_id: refundId, amount };
  } catch (err) {
    await Payment.create({
      booking_id: booking._id,
      user_id: booking.user_id,
      type: 'REFUND',
      provider: MOCK ? 'mock' : 'razorpay',
      order_id: booking.payment.order_id,
      payment_id: paymentId,
      amount,
      status: 'FAILED',
      note: `${note || ''} | ${err.message}`,
    }).catch(() => {});
    return { ok: false, refund_id: null, amount: 0 };
  }
}

export const logPayment = (data) => Payment.create(data);