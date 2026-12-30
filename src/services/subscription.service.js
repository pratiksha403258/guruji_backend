// import mongoose from 'mongoose';
// import { Subscription, SUBSCRIPTION_STATUS as SS } from '../models/Subscription.model.js';
// import { GurujiProfile } from '../models/GurujiProfile.model.js';
// import { ApiError } from '../utils/ApiError.js';
// import { env } from '../config/env.js';
// import { KYC_STATUS } from '../config/constants.js';
// import { getPagination, paged } from '../utils/pagination.js';
// import { getSettings, isPlanActive, activePlans } from './settings.service.js';
// import * as payments from './payment.service.js';
// import { notify } from './notification.service.js';

// const DAY = 86400000;
// const daysLeft = (date, now) => (date && date > now ? Math.ceil((date - now) / DAY) : 0);

// const serialize = (s) => ({
//   id: s._id,
//   plan: s.plan,
//   status: s.status,
//   starts_at: s.starts_at,
//   expires_at: s.expires_at,
//   paid_at: s.payment?.paid_at ?? null,
//   created_at: s.createdAt,
// });

// // ---------------------------------------------------------------- read
// /** Everything the Guruji's "My plan" screen needs */
// export async function getMySubscription(userId) {
//   const now = new Date();
//   const [profile, settings, history] = await Promise.all([
//     GurujiProfile.findOne({ user_id: userId }).lean(),
//     getSettings(),
//     Subscription.find({ guruji_id: userId, status: SS.PAID }).sort({ createdAt: -1 }).limit(10).lean(),
//   ]);

//   const verified = profile?.kyc_status === KYC_STATUS.VERIFIED;
//   const trialActive = !!profile?.trial_ends_at && profile.trial_ends_at > now;
//   const planActive = !!profile?.subscription_expires_at && profile.subscription_expires_at > now;

//   // Fallback for older profiles where active_subscription wasn't stored yet:
//   const latestPaid = history[0];
//   const activeSub = profile?.active_subscription?.plan_code
//     ? {
//         plan_code: profile.active_subscription.plan_code,
//         plan_name: profile.active_subscription.plan_name,
//         status: planActive ? 'ACTIVE' : 'EXPIRED',
//         is_active: planActive,
//         expires_at: profile.subscription_expires_at ?? profile.active_subscription.expires_at,
//       }
//     : latestPaid
//     ? {
//         plan_code: latestPaid.plan.code,
//         plan_name: latestPaid.plan.name,
//         status: planActive ? 'ACTIVE' : 'EXPIRED',
//         is_active: planActive,
//         expires_at: profile?.subscription_expires_at ?? latestPaid.expires_at,
//       }
//     : null;

//   return {
//     subscription_required: settings.is_subscription_enabled,
//     kyc_status: profile?.kyc_status ?? KYC_STATUS.PENDING,
//     is_listed: verified && (!settings.is_subscription_enabled || trialActive || planActive),

//     // Top-level fields requested
//     plan_code: activeSub?.plan_code ?? null,
//     status: activeSub?.status ?? null,
//     is_active: activeSub?.is_active ?? false,
//     subscription_expires_at: profile?.subscription_expires_at ?? null,

//     // Nested subscription object
//     subscription: activeSub,

//     trial: {
//       ends_at: profile?.trial_ends_at ?? null,
//       days_left: daysLeft(profile?.trial_ends_at, now),
//       is_active: trialActive,
//     },
//     plan: {
//       code: activeSub?.plan_code ?? null,
//       name: activeSub?.plan_name ?? null,
//       expires_at: profile?.subscription_expires_at ?? null,
//       days_left: daysLeft(profile?.subscription_expires_at, now),
//       is_active: planActive,
//       is_featured: !!profile?.is_featured,
//     },
//     plans: activePlans(settings),
//     history: history.map(serialize),
//   };
// }

// // ---------------------------------------------------------------- buy
// /** Step 1: choose a plan. Returns the gateway order the app opens in checkout (or checkout = null for a free plan). */
// export async function purchase(user, { plan_code }) {
//   const [profile, settings] = await Promise.all([GurujiProfile.findOne({ user_id: user._id }).lean(), getSettings()]);
//   if (profile?.kyc_status !== KYC_STATUS.VERIFIED) throw ApiError.conflict('You can buy a plan after your KYC is approved');

//   const plan = settings.plans.find((p) => p.code.toUpperCase() === plan_code.toUpperCase());
//   if (!plan) throw ApiError.badRequest('Unknown plan');
//   if (!isPlanActive(plan)) throw ApiError.badRequest('This plan is not available anymore');

//   const sub = await Subscription.create({
//     guruji_id: user._id,
//     plan: { code: plan.code, name: plan.name, price: plan.price, duration_days: plan.duration_days, is_featured: !!plan.is_featured },
//   });

//   if (plan.price <= 0) {
//     const paid = await markSubscriptionPaid(sub, { payment_id: 'free', source: 'free plan' });
//     return { subscription: serialize(paid), checkout: null };
//   }

//   let checkout;
//   try {
//     checkout = await payments.createSubscriptionOrder({ subscription: sub, amount: plan.price });
//   } catch (err) {
//     await Subscription.deleteOne({ _id: sub._id }); // gateway down: nothing was charged, leave no orphan
//     throw err;
//   }
//   sub.payment.order_id = checkout.order_id;
//   await Subscription.updateOne({ _id: sub._id }, { $set: { 'payment.order_id': checkout.order_id } });
//   return { subscription: serialize(sub), checkout };
// }

// /** Step 2: the app sends back what Razorpay returned. Safe to call twice. */
// export async function verifyPurchase(user, id, { razorpay_order_id, razorpay_payment_id, razorpay_signature }) {
//   const sub = await Subscription.findOne({ _id: id, guruji_id: user._id });
//   if (!sub) throw ApiError.notFound('Subscription purchase not found');
//   if (sub.status === SS.PAID) return { subscription: serialize(sub), ...(await getMySubscription(user._id)) }; // already done
//   if (sub.payment.order_id !== razorpay_order_id) throw ApiError.badRequest('Order does not belong to this purchase');

//   const ok = payments.verifyCheckoutSignature({ order_id: razorpay_order_id, payment_id: razorpay_payment_id, signature: razorpay_signature });
//   if (!ok) throw ApiError.badRequest('Payment signature verification failed');

//   const paid = await markSubscriptionPaid(sub, { payment_id: razorpay_payment_id, source: 'app' });
//   return { subscription: serialize(paid), ...(await getMySubscription(user._id)) };
// }

// /**
//  * Mark a purchase as paid and extend the Guruji's listing. Idempotent: the app call and the webhook can both arrive.
//  * A plan bought while another is running is added after it (days stack), never overlapped.
//  */
// export async function markSubscriptionPaid(sub, { payment_id, source }) {
//   const now = new Date();
//   const claimed = await Subscription.findOneAndUpdate(
//     { _id: sub._id, status: SS.PENDING_PAYMENT },
//     { $set: { status: SS.PAID, 'payment.payment_id': payment_id, 'payment.paid_at': now } },
//     { new: true }
//   );
//   if (!claimed) return Subscription.findById(sub._id); // already processed by the other path

//   const ms = claimed.plan.duration_days * DAY;

//   // 1. Calculate new expiry first
//   const currentProfile = await GurujiProfile.findOne({ user_id: claimed.guruji_id }).lean();
//   const baseDate = currentProfile?.subscription_expires_at && currentProfile.subscription_expires_at > now
//     ? currentProfile.subscription_expires_at
//     : now;
//   const expires_at = new Date(baseDate.getTime() + ms);

//   // 2. Update GurujiProfile with plan details + ACTIVE status
//   await GurujiProfile.updateOne(
//     { user_id: claimed.guruji_id },
//     {
//       $set: {
//         subscription_expires_at: expires_at,
//         is_featured: claimed.plan.is_featured ? true : (currentProfile?.is_featured && currentProfile?.subscription_expires_at > now),
//         active_subscription: {
//           subscription_id: claimed._id,
//           plan_code: claimed.plan.code,
//           plan_name: claimed.plan.name,
//           status: 'ACTIVE',
//           is_active: true,
//           expires_at,
//         },
//       },
//     }
//   );

//   // 3. Update Subscription document with starts_at / expires_at
//   const done = await Subscription.findByIdAndUpdate(
//     claimed._id,
//     { $set: { starts_at: new Date(expires_at.getTime() - ms), expires_at } },
//     { new: true }
//   );

//   await payments.logPayment({
//     subscription_id: claimed._id,
//     user_id: claimed.guruji_id,
//     type: 'PAYMENT',
//     provider: env.PAYMENT_MODE,
//     order_id: claimed.payment.order_id,
//     payment_id,
//     amount: claimed.plan.price,
//     status: 'PAID',
//     note: source,
//   });

//   await notify(claimed.guruji_id, {
//     title: 'Plan activated',
//     body: `${claimed.plan.name} is active until ${expires_at.toISOString().slice(0, 10)}`,
//     data: { subscription_id: String(claimed._id), plan_code: claimed.plan.code },
//   });

//   return done;
// }

// /** Razorpay webhook backup (called from the booking webhook when the order is not a booking). Returns true if handled. */
// export async function handleSubscriptionWebhook(entity) {
//   const sub = await Subscription.findOne({ 'payment.order_id': entity.order_id });
//   if (!sub) return false;
//   if (entity.amount !== Math.round(sub.plan.price * 100)) {
//     console.error('Subscription webhook amount mismatch', entity.order_id, entity.amount);
//     return false;
//   }
//   await markSubscriptionPaid(sub, { payment_id: entity.id, source: 'webhook' });
//   return true;
// }

// // ---------------------------------------------------------------- housekeeping
// /** Featured badge ends together with the plan. Idempotent, runs from the minute job. */
// export async function expireFeatured() {
//   const now = new Date();
//   const r = await GurujiProfile.updateMany(
//     { is_featured: true, subscription_expires_at: { $lt: now } },
//     { $set: { is_featured: false } }
//   );

//   // Mark expired active subscriptions
//   await GurujiProfile.updateMany(
//     { 'active_subscription.is_active': true, subscription_expires_at: { $lt: now } },
//     { $set: { 'active_subscription.is_active': false, 'active_subscription.status': 'EXPIRED' } }
//   );

//   return r.modifiedCount;
// }
// // ---------------------------------------------------------------- admin
// export async function adminListSubscriptions({ status, guruji_id, ...rest }) {
//   const pg = getPagination(rest);
//   const filter = { status: status || SS.PAID };
//   if (guruji_id) filter.guruji_id = guruji_id;

//   const paidFilter = { status: SS.PAID };
//   if (guruji_id) paidFilter.guruji_id = new mongoose.Types.ObjectId(guruji_id);

//   const [rows, total, sum] = await Promise.all([
//     Subscription.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).populate('guruji_id', 'full_name phone').lean(),
//     Subscription.countDocuments(filter),
//     Subscription.aggregate([{ $match: paidFilter }, { $group: { _id: null, revenue: { $sum: '$plan.price' }, count: { $sum: 1 } } }]),
//   ]);

//   return {
//     ...paged(
//       rows.map((s) => ({
//         ...serialize(s),
//         guruji: s.guruji_id && { id: s.guruji_id._id, full_name: s.guruji_id.full_name, phone: s.guruji_id.phone },
//         payment_id: s.payment?.payment_id ?? null,
//       })),
//       total,
//       pg
//     ),
//     summary: { paid_count: sum[0]?.count ?? 0, revenue: sum[0]?.revenue ?? 0 },
//   };
// }


import mongoose from 'mongoose';
import { Subscription, SUBSCRIPTION_STATUS as SS } from '../models/Subscription.model.js';
import { GurujiProfile } from '../models/GurujiProfile.model.js';
import { User } from '../models/User.model.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';
import { KYC_STATUS, ROLES } from '../config/constants.js';
import { getPagination, paged } from '../utils/pagination.js';
import { getSettings, isPlanActive, activePlans } from './settings.service.js';
import * as payments from './payment.service.js';
import { notify } from './notification.service.js';

const DAY = 86400000;
const daysLeft = (date, now) => (date && date > now ? Math.ceil((date - now) / DAY) : 0);

const serialize = (s) => ({
  id: s._id,
  plan: s.plan,
  status: s.status,
  starts_at: s.starts_at,
  expires_at: s.expires_at,
  paid_at: s.payment?.paid_at ?? null,
  created_at: s.createdAt,
});

// ---------------------------------------------------------------- read
/** Everything the Guruji's "My plan" screen needs */
export async function getMySubscription(userId) {
  const now = new Date();
  const [profile, settings, history] = await Promise.all([
    GurujiProfile.findOne({ user_id: userId }).lean(),
    getSettings(),
    Subscription.find({ guruji_id: userId, status: SS.PAID }).sort({ createdAt: -1 }).limit(10).lean(),
  ]);

  const verified = profile?.kyc_status === KYC_STATUS.VERIFIED;
  const trialActive = !!profile?.trial_ends_at && profile.trial_ends_at > now;
  const planActive = !!profile?.subscription_expires_at && profile.subscription_expires_at > now;

  // Fallback for older profiles where active_subscription wasn't stored yet:
  const latestPaid = history[0];
  const activeSub = profile?.active_subscription?.plan_code
    ? {
        plan_code: profile.active_subscription.plan_code,
        plan_name: profile.active_subscription.plan_name,
        status: planActive ? 'ACTIVE' : 'EXPIRED',
        is_active: planActive,
        expires_at: profile.subscription_expires_at ?? profile.active_subscription.expires_at,
      }
    : latestPaid
    ? {
        plan_code: latestPaid.plan.code,
        plan_name: latestPaid.plan.name,
        status: planActive ? 'ACTIVE' : 'EXPIRED',
        is_active: planActive,
        expires_at: profile?.subscription_expires_at ?? latestPaid.expires_at,
      }
    : null;

  return {
    subscription_required: settings.is_subscription_enabled,
    kyc_status: profile?.kyc_status ?? KYC_STATUS.PENDING,
    is_listed: verified && (!settings.is_subscription_enabled || trialActive || planActive),

    // Top-level fields requested
    plan_code: activeSub?.plan_code ?? null,
    status: activeSub?.status ?? null,
    is_active: activeSub?.is_active ?? false,
    subscription_expires_at: profile?.subscription_expires_at ?? null,

    // Nested subscription object
    subscription: activeSub,

    trial: {
      ends_at: profile?.trial_ends_at ?? null,
      days_left: daysLeft(profile?.trial_ends_at, now),
      is_active: trialActive,
    },
    plan: {
      code: activeSub?.plan_code ?? null,
      name: activeSub?.plan_name ?? null,
      expires_at: profile?.subscription_expires_at ?? null,
      days_left: daysLeft(profile?.subscription_expires_at, now),
      is_active: planActive,
      is_featured: !!profile?.is_featured,
    },
    plans: activePlans(settings),
    history: history.map(serialize),
  };
}

// ---------------------------------------------------------------- buy
/** Step 1: choose a plan. Returns the gateway order the app opens in checkout (or checkout = null for a free plan). */
export async function purchase(user, { plan_code }) {
  const [profile, settings] = await Promise.all([GurujiProfile.findOne({ user_id: user._id }).lean(), getSettings()]);
  if (profile?.kyc_status !== KYC_STATUS.VERIFIED) throw ApiError.conflict('You can buy a plan after your KYC is approved');

  const plan = settings.plans.find((p) => p.code.toUpperCase() === plan_code.toUpperCase());
  if (!plan) throw ApiError.badRequest('Unknown plan');
  if (!isPlanActive(plan)) throw ApiError.badRequest('This plan is not available anymore');

  const sub = await Subscription.create({
    guruji_id: user._id,
    plan: { code: plan.code, name: plan.name, price: plan.price, duration_days: plan.duration_days, is_featured: !!plan.is_featured },
  });

  if (plan.price <= 0) {
    const paid = await markSubscriptionPaid(sub, { payment_id: 'free', source: 'free plan' });
    return { subscription: serialize(paid), checkout: null };
  }

  let checkout;
  try {
    checkout = await payments.createSubscriptionOrder({ subscription: sub, amount: plan.price });
  } catch (err) {
    await Subscription.deleteOne({ _id: sub._id }); // gateway down: nothing was charged, leave no orphan
    throw err;
  }
  sub.payment.order_id = checkout.order_id;
  await Subscription.updateOne({ _id: sub._id }, { $set: { 'payment.order_id': checkout.order_id } });
  return { subscription: serialize(sub), checkout };
}

/** Step 2: the app sends back what Razorpay returned. Safe to call twice. */
export async function verifyPurchase(user, id, { razorpay_order_id, razorpay_payment_id, razorpay_signature }) {
  const sub = await Subscription.findOne({ _id: id, guruji_id: user._id });
  if (!sub) throw ApiError.notFound('Subscription purchase not found');
  if (sub.status === SS.PAID) return { subscription: serialize(sub), ...(await getMySubscription(user._id)) }; // already done
  if (sub.payment.order_id !== razorpay_order_id) throw ApiError.badRequest('Order does not belong to this purchase');

  const ok = payments.verifyCheckoutSignature({ order_id: razorpay_order_id, payment_id: razorpay_payment_id, signature: razorpay_signature });
  if (!ok) throw ApiError.badRequest('Payment signature verification failed');

  const paid = await markSubscriptionPaid(sub, { payment_id: razorpay_payment_id, source: 'app' });
  return { subscription: serialize(paid), ...(await getMySubscription(user._id)) };
}

/** Tell every active admin who bought which plan. Never breaks the purchase. */
async function notifyAdminsPlanBought(sub) {
  try {
    const [guruji, admins] = await Promise.all([
      User.findById(sub.guruji_id).select('full_name phone').lean(),
      User.find({ role: ROLES.ADMIN, is_active: true }).select('_id').lean(),
    ]);
    await Promise.all(
      admins.map((a) =>
        notify(a._id, {
          title: 'New plan purchase',
          body: `${guruji?.full_name || guruji?.phone || 'A Guruji'} bought ${sub.plan.name} (₹${sub.plan.price})`,
          data: { type: 'PLAN_PURCHASED', subscription_id: String(sub._id), guruji_id: String(sub.guruji_id) },
        })
      )
    );
  } catch (err) {
    console.error('admin plan notification failed', err.message);
  }
}

/**
 * Mark a purchase as paid and extend the Guruji's listing. Idempotent: the app call and the webhook can both arrive.
 * A plan bought while another is running is added after it (days stack), never overlapped.
 */
export async function markSubscriptionPaid(sub, { payment_id, source }) {
  const now = new Date();
  const claimed = await Subscription.findOneAndUpdate(
    { _id: sub._id, status: SS.PENDING_PAYMENT },
    { $set: { status: SS.PAID, 'payment.payment_id': payment_id, 'payment.paid_at': now } },
    { new: true }
  );
  if (!claimed) return Subscription.findById(sub._id); // already processed by the other path

  const ms = claimed.plan.duration_days * DAY;

  // 1. Calculate new expiry first
  const currentProfile = await GurujiProfile.findOne({ user_id: claimed.guruji_id }).lean();
  const baseDate = currentProfile?.subscription_expires_at && currentProfile.subscription_expires_at > now
    ? currentProfile.subscription_expires_at
    : now;
  const expires_at = new Date(baseDate.getTime() + ms);

  // 2. Update GurujiProfile with plan details + ACTIVE status
  await GurujiProfile.updateOne(
    { user_id: claimed.guruji_id },
    {
      $set: {
        subscription_expires_at: expires_at,
        is_featured: claimed.plan.is_featured ? true : (currentProfile?.is_featured && currentProfile?.subscription_expires_at > now),
        active_subscription: {
          subscription_id: claimed._id,
          plan_code: claimed.plan.code,
          plan_name: claimed.plan.name,
          status: 'ACTIVE',
          is_active: true,
          expires_at,
        },
      },
    }
  );

  // 3. Update Subscription document with starts_at / expires_at
  const done = await Subscription.findByIdAndUpdate(
    claimed._id,
    { $set: { starts_at: new Date(expires_at.getTime() - ms), expires_at } },
    { new: true }
  );

  await payments.logPayment({
    subscription_id: claimed._id,
    user_id: claimed.guruji_id,
    type: 'PAYMENT',
    provider: env.PAYMENT_MODE,
    order_id: claimed.payment.order_id,
    payment_id,
    amount: claimed.plan.price,
    status: 'PAID',
    note: source,
  });

  await notify(claimed.guruji_id, {
    title: 'Plan activated',
    body: `${claimed.plan.name} is active until ${expires_at.toISOString().slice(0, 10)}`,
    data: { subscription_id: String(claimed._id), plan_code: claimed.plan.code },
  });
  await notifyAdminsPlanBought(claimed);

  return done;
}

/** Razorpay webhook backup (called from the booking webhook when the order is not a booking). Returns true if handled. */
export async function handleSubscriptionWebhook(entity) {
  const sub = await Subscription.findOne({ 'payment.order_id': entity.order_id });
  if (!sub) return false;
  if (entity.amount !== Math.round(sub.plan.price * 100)) {
    console.error('Subscription webhook amount mismatch', entity.order_id, entity.amount);
    return false;
  }
  await markSubscriptionPaid(sub, { payment_id: entity.id, source: 'webhook' });
  return true;
}

// ---------------------------------------------------------------- housekeeping
/** Featured badge ends together with the plan. Idempotent, runs from the minute job. */
export async function expireFeatured() {
  const now = new Date();
  const r = await GurujiProfile.updateMany(
    { is_featured: true, subscription_expires_at: { $lt: now } },
    { $set: { is_featured: false } }
  );

  // Mark expired active subscriptions
  await GurujiProfile.updateMany(
    { 'active_subscription.is_active': true, subscription_expires_at: { $lt: now } },
    { $set: { 'active_subscription.is_active': false, 'active_subscription.status': 'EXPIRED' } }
  );

  return r.modifiedCount;
}
// ---------------------------------------------------------------- admin
export async function adminListSubscriptions({ status, guruji_id, ...rest }) {
  const pg = getPagination(rest);
  const filter = { status: status || SS.PAID };
  if (guruji_id) filter.guruji_id = guruji_id;

  const paidFilter = { status: SS.PAID };
  if (guruji_id) paidFilter.guruji_id = new mongoose.Types.ObjectId(guruji_id);

  const [rows, total, sum] = await Promise.all([
    Subscription.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).populate('guruji_id', 'full_name phone').lean(),
    Subscription.countDocuments(filter),
    Subscription.aggregate([{ $match: paidFilter }, { $group: { _id: null, revenue: { $sum: '$plan.price' }, count: { $sum: 1 } } }]),
  ]);

  return {
    ...paged(
      rows.map((s) => ({
        ...serialize(s),
        guruji: s.guruji_id && { id: s.guruji_id._id, full_name: s.guruji_id.full_name, phone: s.guruji_id.phone },
        payment_id: s.payment?.payment_id ?? null,
      })),
      total,
      pg
    ),
    summary: { paid_count: sum[0]?.count ?? 0, revenue: sum[0]?.revenue ?? 0 },
  };
}