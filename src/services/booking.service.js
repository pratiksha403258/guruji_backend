import crypto from 'crypto';
import { Booking } from '../models/Booking.model.js';
import { GurujiProfile } from '../models/GurujiProfile.model.js';
import { GurujiPooja } from '../models/GurujiPooja.model.js';
import { Pooja } from '../models/Pooja.model.js';
import { Locality } from '../models/Locality.model.js';
import { AvailabilityBlock } from '../models/AvailabilityBlock.model.js';
import { User } from '../models/User.model.js';
import { Payment } from '../models/Payment.model.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';
import {
  BOOKING_STATUS as S,
  PAYMENT_STATUS as P,
  BLOCK_SLOTS,
  KYC_STATUS,
  ROLES,
  BOOKING_LIMITS,
  SLOT_HOLDING_STATUSES,
} from '../config/constants.js';
import { addDays, slotStartAt, todayIST } from '../utils/date.js';
import { getPagination, paged } from '../utils/pagination.js';
import { getSettings, listingFilter } from './settings.service.js';
import * as payments from './payment.service.js';
import { notify } from './notification.service.js';

// ---------------------------------------------------------------- helpers
export function assertDateBookable(date) {
  const today = todayIST();
  if (date < today) throw ApiError.badRequest('Date is in the past');
  if (date > addDays(today, BOOKING_LIMITS.MAX_DAYS_AHEAD)) throw ApiError.badRequest('Date is too far ahead');
}

export const slotTooSoon = (date, slot) =>
  slotStartAt(date, slot).getTime() - Date.now() < BOOKING_LIMITS.MIN_LEAD_HOURS * 3600 * 1000;

/** Free slots whose payment window ran out. Safe to call from anywhere, any number of times. */
export async function releaseExpiredLocks(extra = {}) {
  const res = await Booking.updateMany(
    { status: S.PENDING_PAYMENT, lock_expires_at: { $lt: new Date() }, ...extra },
    { $set: { status: S.EXPIRED, slot_active: false, 'payment.status': P.FAILED } }
  );
  return res.modifiedCount;
}

const newOtp = () => {
  const otp = String(crypto.randomInt(1000, 10000));
  const salt = crypto.randomBytes(8).toString('hex');
  return { otp, salt, hash: crypto.createHash('sha256').update(salt + otp).digest('hex') };
};

const sameOtp = (given, expected) => {
  const a = Buffer.from(String(given));
  const b = Buffer.from(String(expected));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const isParticipant = (b, userId) => [String(b.user_id), String(b.guruji_id)].includes(String(userId));

const loadMine = async (id, userId, select = '') => {
  const q = Booking.findById(id);
  if (select) q.select(select);
  const b = await q;
  if (!b || !isParticipant(b, userId)) throw ApiError.notFound('Booking not found');
  return b;
};

// ---------------------------------------------------------------- create
export async function createBooking(user, body) {
    const { guruji_id, pooja_id, locality_id, date, slot, with_samagri, address, notes, pay_advance } = body;

  assertDateBookable(date);
  if (slotTooSoon(date, slot))
    throw ApiError.badRequest(`Bookings must be made at least ${BOOKING_LIMITS.MIN_LEAD_HOURS} hours before the slot`);
  if (String(guruji_id) === String(user._id)) throw ApiError.badRequest('Invalid Guruji');

  const settings = await getSettings();

  const [profile, gurujiUser, offer, pooja, locality] = await Promise.all([
    GurujiProfile.findOne({
      user_id: guruji_id,
      kyc_status: KYC_STATUS.VERIFIED,
      service_locality_ids: locality_id,
      ...listingFilter(settings),
    }).lean(),
    User.findOne({ _id: guruji_id, role: ROLES.GURUJI, is_active: true }).select('_id').lean(),
    GurujiPooja.findOne({ guruji_id, pooja_id, is_active: true }).lean(),
    Pooja.findOne({ _id: pooja_id, is_active: true }).lean(),
    Locality.findOne({ _id: locality_id, is_active: true }).lean(),
  ]);
  if (!pooja || !locality) throw ApiError.notFound('Pooja or locality not found');
  if (!profile || !gurujiUser || !offer) throw ApiError.badRequest('This Guruji is not available for the selected pooja or area');

  // Housekeeping + abuse guard
  await releaseExpiredLocks({ guruji_id, date, slot });
  const pending = await Booking.countDocuments({ user_id: user._id, status: S.PENDING_PAYMENT });
  if (pending >= BOOKING_LIMITS.MAX_PENDING_PER_USER)
    throw ApiError.tooMany('You have unpaid bookings. Complete or cancel them first');

  if (await AvailabilityBlock.exists({ guruji_id, date, slot: { $in: [slot, BLOCK_SLOTS.FULL] } }))
    throw ApiError.conflict('This Guruji is not available on the selected date and slot');

  // ---- price snapshot ----
  const dakshina = with_samagri ? offer.fee_with_samagri : offer.fee_without_samagri;
  
  const advance_token = pay_advance === false ? 0 : Math.min(settings.advance_token, dakshina);
  const convenience_fee = pay_advance === false ? 0 : settings.convenience_fee;
  const pay_online = advance_token + convenience_fee;
  const otp = newOtp();

  let booking;
  try {
    booking = await Booking.create({
      user_id: user._id,
      guruji_id,
      pooja_id,
      locality_id,
      date,
      slot,
      with_samagri,
      address,
      notes,
      price_snapshot: { dakshina, advance_token, convenience_fee, pay_online, balance_due: dakshina - advance_token },
      status: S.PENDING_PAYMENT,
      slot_active: true,
      lock_expires_at: new Date(Date.now() + env.SLOT_LOCK_MINUTES * 60 * 1000),
      start_otp: otp.otp,
      start_otp_salt: otp.salt,
      start_otp_hash: otp.hash,
    });
  } catch (err) {
    // The unique partial index decided: someone else holds this slot
    if (err.code === 11000) throw ApiError.conflict('Sorry, this slot was just booked by someone else');
    throw err;
  }

  // Nothing to collect online (both fees configured as 0): confirm straight away
  if (pay_online <= 0) {
    const confirmed = await markPaid(booking, { payment_id: 'free', source: 'free' });
    return { booking: await serializeDetail(confirmed, user), checkout: null };
  }

  let checkout;
  try {
    checkout = await payments.createOrder({ booking, amount: pay_online });
  } catch (err) {
    await Booking.updateOne({ _id: booking._id }, { $set: { status: S.EXPIRED, slot_active: false } });
    throw err;
  }
  await Booking.updateOne({ _id: booking._id }, { $set: { 'payment.order_id': checkout.order_id } });
  const fresh = await Booking.findById(booking._id);

  return {
    booking: await serializeDetail(fresh, user),
    checkout: { ...checkout, lock_expires_at: booking.lock_expires_at },
  };
}

// ---------------------------------------------------------------- payment confirmation
/**
 * Turn a paid PENDING_PAYMENT booking into CONFIRMED. Idempotent and safe against races:
 * both the app callback and the Razorpay webhook may arrive, in any order, more than once.
 */
export async function markPaid(booking, { payment_id, source }) {
  const paidFields = {
    'payment.status': P.PAID,
    'payment.payment_id': payment_id,
    'payment.paid_at': new Date(),
  };

  const confirmed = await Booking.findOneAndUpdate(
    { _id: booking._id, status: S.PENDING_PAYMENT },
    { $set: { ...paidFields, status: S.CONFIRMED, confirmed_at: new Date(), lock_expires_at: null } },
    { new: true }
  );

  if (confirmed) {
    await payments.logPayment({
      booking_id: confirmed._id,
      user_id: confirmed.user_id,
      type: 'PAYMENT',
      provider: env.PAYMENT_MODE,
      order_id: confirmed.payment.order_id,
      payment_id,
      amount: confirmed.price_snapshot.pay_online,
      status: 'PAID',
      note: source,
    });
    await Promise.all([
      notify(confirmed.guruji_id, { title: 'New booking', body: `New pooja booking on ${confirmed.date}`, data: { booking_id: String(confirmed._id) } }),
      notify(confirmed.user_id, { title: 'Booking confirmed', body: `Your booking on ${confirmed.date} is confirmed`, data: { booking_id: String(confirmed._id) } }),
    ]);
    return confirmed;
  }

  const current = await Booking.findById(booking._id);
  if ([S.CONFIRMED, S.STARTED, S.COMPLETED].includes(current.status)) return current; // duplicate callback

  // Money arrived but the lock had already been released. Try to take the slot back.
  if (current.status === S.EXPIRED) {
    try {
      const revived = await Booking.findOneAndUpdate(
        { _id: current._id, status: S.EXPIRED },
        { $set: { ...paidFields, status: S.CONFIRMED, slot_active: true, confirmed_at: new Date(), lock_expires_at: null } },
        { new: true }
      );
      if (revived) return revived;
    } catch (err) {
      if (err.code !== 11000) throw err; // slot was taken meanwhile
    }
  }

  // Cannot honour the booking: give the money back
  await Booking.updateOne({ _id: current._id }, { $set: paidFields });
  const withPayment = await Booking.findById(current._id);
  const r = await payments.refund({ booking: withPayment, amount: current.price_snapshot.pay_online, note: 'slot no longer available' });
  await Booking.updateOne(
    { _id: current._id },
    {
      $set: {
        'payment.status': r.ok ? P.REFUNDED : P.PAID,
        'payment.refunded_amount': r.amount,
        'payment.refund_id': r.refund_id,
        'payment.refund_failed': !r.ok,
      },
    }
  );
  throw ApiError.conflict('The slot is no longer available. Your payment will be refunded');
}

export async function verifyPayment(user, id, { razorpay_order_id, razorpay_payment_id, razorpay_signature }) {
  const booking = await Booking.findOne({ _id: id, user_id: user._id });
  if (!booking) throw ApiError.notFound('Booking not found');
  if (booking.payment.order_id !== razorpay_order_id) throw ApiError.badRequest('Order does not belong to this booking');

  const ok = payments.verifyCheckoutSignature({
    order_id: razorpay_order_id,
    payment_id: razorpay_payment_id,
    signature: razorpay_signature,
  });
  if (!ok) throw ApiError.badRequest('Payment signature verification failed');

  const confirmed = await markPaid(booking, { payment_id: razorpay_payment_id, source: 'app' });
  return serializeDetail(await Booking.findById(confirmed._id).select('+start_otp'), user);
}

/** Razorpay webhook: backup in case the app closes before calling verify-payment */
export async function handleRazorpayWebhook({ rawBody, signature, event }) {
  if (!payments.verifyWebhookSignature(rawBody, signature)) throw ApiError.unauthorized('Invalid webhook signature');

  if (!['payment.captured', 'order.paid'].includes(event?.event)) return { handled: false };
  const entity = event.payload?.payment?.entity;
  if (!entity?.order_id) return { handled: false };

  const booking = await Booking.findOne({ 'payment.order_id': entity.order_id });
  if (!booking) return { handled: false };
  if (entity.amount !== booking.price_snapshot.pay_online * 100) {
    console.error('Webhook amount mismatch', entity.order_id, entity.amount);
    return { handled: false };
  }
  try {
    await markPaid(booking, { payment_id: entity.id, source: 'webhook' });
  } catch (err) {
    if (err.statusCode !== 409) throw err; // 409 = auto-refunded, nothing more to do
  }
  return { handled: true };
}

// ---------------------------------------------------------------- read
const personBrief = (u) => (u ? { id: u._id, full_name: u.full_name ?? null } : null);

function listItem(b, viewerIsGuruji) {
  const other = viewerIsGuruji ? b.user_id : b.guruji_id;
  return {
    id: b._id,
    status: b.status,
    date: b.date,
    slot: b.slot,
    with_samagri: b.with_samagri,
    pooja: b.pooja_id && { id: b.pooja_id._id, name: b.pooja_id.name },
    locality: b.locality_id && { id: b.locality_id._id, name: b.locality_id.name },
    counterparty: personBrief(other),
    price_snapshot: b.price_snapshot,
    needs_reassignment: b.needs_reassignment || undefined,
    created_at: b.createdAt,
  };
}

export async function listMyBookings(user, query) {
  const pg = getPagination(query);
  const isGuruji = user.role === ROLES.GURUJI;
  const filter = isGuruji ? { guruji_id: user._id, status: { $nin: [S.PENDING_PAYMENT, S.EXPIRED] } } : { user_id: user._id };
  if (query.status) {
    filter.status = isGuruji ? { $in: [query.status], $nin: [S.PENDING_PAYMENT, S.EXPIRED] } : query.status;
  }
  const [rows, total] = await Promise.all([
    Booking.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit)
      .populate('pooja_id', 'name')
      .populate('locality_id', 'name')
      .populate('user_id', 'full_name')
      .populate('guruji_id', 'full_name')
      .lean(),
    Booking.countDocuments(filter),
  ]);
  return paged(rows.map((b) => listItem(b, isGuruji)), total, pg);
}

/** Booking detail with privacy rules applied for whoever is looking */
export async function serializeDetail(booking, viewer) {
  const b = await Booking.findById(booking._id)
    .select('+start_otp +start_otp_salt +start_otp_hash')
    .populate('pooja_id', 'name samagri_items')
    .populate('locality_id', 'name pincode')
    .populate('user_id', 'full_name phone')
    .populate('guruji_id', 'full_name phone')
    .lean();

  const viewerIsGuruji = String(b.guruji_id._id) === String(viewer._id);
  const active = [S.CONFIRMED, S.STARTED].includes(b.status);
  const confirmedOrLater = [S.CONFIRMED, S.STARTED, S.COMPLETED].includes(b.status);
  const other = viewerIsGuruji ? b.user_id : b.guruji_id;

  const out = {
    id: b._id,
    status: b.status,
    date: b.date,
    slot: b.slot,
    with_samagri: b.with_samagri,
    notes: b.notes,
    pooja: { id: b.pooja_id._id, name: b.pooja_id.name, samagri_items: b.with_samagri ? undefined : b.pooja_id.samagri_items },
    locality: { id: b.locality_id._id, name: b.locality_id.name },
    counterparty: {
      id: other._id,
      full_name: other.full_name ?? null,
      phone: active ? other.phone : undefined, // phone only while the booking is live
    },
    price_snapshot: b.price_snapshot,
    payment: {
      status: b.payment.status,
      refunded_amount: b.payment.refunded_amount || 0,
      refund_failed: b.payment.refund_failed || undefined,
    },
    lock_expires_at: b.status === S.PENDING_PAYMENT ? b.lock_expires_at : undefined,
    confirmed_at: b.confirmed_at,
    started_at: b.started_at,
    completed_at: b.completed_at,
    cancelled_at: b.cancelled_at,
    cancel_reason: b.cancel_reason,
    needs_reassignment: b.needs_reassignment || undefined,
    review: b.review?.rating ? b.review : undefined,
    created_at: b.createdAt,
  };

  // Address is shared with the Guruji only after payment
  if (!viewerIsGuruji || confirmedOrLater) out.address = b.address;

  if (b.status === S.CONFIRMED) {
    if (viewerIsGuruji) {
      // Guruji never sees the OTP. The app hashes what the family reads out and compares: sha256(salt + otp)
      out.start_verification = { salt: b.start_otp_salt, hash: b.start_otp_hash };
    } else {
      out.start_otp = b.start_otp; // family shows this to the Guruji at arrival
    }
  }
  return out;
}

export async function getBooking(user, id) {
  const b = await loadMine(id, user._id);
  if (String(b.guruji_id) === String(user._id) && [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status))
    throw ApiError.notFound('Booking not found');
  return serializeDetail(b, user);
}

export async function getStartOtp(user, id) {
  const b = await Booking.findOne({ _id: id, user_id: user._id }).select('+start_otp');
  if (!b) throw ApiError.notFound('Booking not found');
  if (b.status !== S.CONFIRMED)
    throw ApiError.conflict(`OTP is available only for a CONFIRMED booking. This booking is ${b.status}`);
  return { booking_id: b._id, status: b.status, date: b.date, slot: b.slot, start_otp: b.start_otp };
}

// ---------------------------------------------------------------- cancel
export async function cancelBooking(user, id, reason) {
  const b = await loadMine(id, user._id);
  const byGuruji = String(b.guruji_id) === String(user._id);

  const allowed = byGuruji ? [S.CONFIRMED] : [S.PENDING_PAYMENT, S.CONFIRMED];
  if (!allowed.includes(b.status)) throw ApiError.conflict(`A booking that is ${b.status} cannot be cancelled`);

  const wasPaid = b.status === S.CONFIRMED;
  const { advance_token, pay_online } = b.price_snapshot;
  const hoursLeft = (slotStartAt(b.date, b.slot).getTime() - Date.now()) / 3600000;

  let refundAmount = 0;
  let compensation = 0;
  if (wasPaid) {
    if (byGuruji) refundAmount = pay_online; // Guruji cancels: family gets everything back
    else if (hoursLeft >= BOOKING_LIMITS.CANCEL_FREE_HOURS) refundAmount = advance_token; // early: token back, platform fee kept
    else compensation = advance_token; // late: token goes to the Guruji
  }

  // Atomic status flip so a double tap can never refund twice
  const cancelled = await Booking.findOneAndUpdate(
    { _id: b._id, status: b.status },
    {
      $set: {
        status: byGuruji ? S.CANCELLED_BY_GURUJI : S.CANCELLED_BY_USER,
        slot_active: false,
        cancelled_at: new Date(),
        cancelled_by: user._id,
        cancel_reason: reason || null,
        guruji_compensation: compensation,
        needs_reassignment: byGuruji,
        lock_expires_at: null,
      },
    },
    { new: true }
  );
  if (!cancelled) throw ApiError.conflict('Booking was just updated. Please refresh');

  if (refundAmount > 0) {
    const r = await payments.refund({
      booking: cancelled,
      amount: refundAmount,
      note: byGuruji ? 'cancelled by Guruji' : 'cancelled by user (>=24h)',
    });
    await Booking.updateOne(
      { _id: cancelled._id },
      {
        $set: {
          'payment.status': r.ok ? (r.amount >= pay_online ? P.REFUNDED : P.PARTIALLY_REFUNDED) : P.PAID,
          'payment.refunded_amount': r.amount,
          'payment.refund_id': r.refund_id,
          'payment.refund_failed': !r.ok,
        },
      }
    );
  } else if (!wasPaid) {
    await Booking.updateOne({ _id: cancelled._id }, { $set: { 'payment.status': P.FAILED } });
  }

  await notify(byGuruji ? b.user_id : b.guruji_id, {
    title: 'Booking cancelled',
    body: `The booking on ${b.date} was cancelled`,
    data: { booking_id: String(b._id) },
  });
  return serializeDetail(cancelled, user);
}

// ---------------------------------------------------------------- start / complete / review
export async function startBooking(user, id, { otp, started_at }) {
  const b = await Booking.findOne({ _id: id, guruji_id: user._id }).select('+start_otp');
  if (!b) throw ApiError.notFound('Booking not found');
  if (b.status !== S.CONFIRMED) throw ApiError.conflict(`Booking is ${b.status}, it cannot be started`);
  if (b.start_attempts >= BOOKING_LIMITS.MAX_START_OTP_ATTEMPTS)
    throw ApiError.tooMany('Too many wrong OTP attempts. Please contact support');

  if (!sameOtp(otp, b.start_otp)) {
    const upd = await Booking.findOneAndUpdate({ _id: b._id }, { $inc: { start_attempts: 1 } }, { new: true });
    const left = BOOKING_LIMITS.MAX_START_OTP_ATTEMPTS - upd.start_attempts;
    throw ApiError.badRequest(`Incorrect OTP. ${Math.max(left, 0)} attempt(s) left`);
  }

  // The Guruji app may have verified offline; accept its timestamp only if it is believable
  let startedAt = new Date();
  if (started_at) {
    const t = new Date(started_at);
    if (!Number.isNaN(t.getTime()) && t <= new Date(Date.now() + 5 * 60 * 1000) && t >= b.confirmed_at) startedAt = t;
  }

  const started = await Booking.findOneAndUpdate(
    { _id: b._id, status: S.CONFIRMED },
    { $set: { status: S.STARTED, started_at: startedAt } },
    { new: true }
  );
  if (!started) throw ApiError.conflict('Booking was just updated. Please refresh');
  await notify(b.user_id, { title: 'Pooja started', body: 'Your Guruji has started the pooja', data: { booking_id: String(b._id) } });
  return serializeDetail(started, user);
}

export async function completeBooking(user, id) {
  const done = await Booking.findOneAndUpdate(
    { _id: id, guruji_id: user._id, status: S.STARTED },
    { $set: { status: S.COMPLETED, completed_at: new Date() } },
    { new: true }
  );
  if (!done) {
    const exists = await Booking.exists({ _id: id, guruji_id: user._id });
    if (!exists) throw ApiError.notFound('Booking not found');
    throw ApiError.conflict('Only a started booking can be completed');
  }
  await GurujiProfile.updateOne({ user_id: user._id }, { $inc: { total_poojas_completed: 1 } });
  await notify(done.user_id, { title: 'Pooja completed', body: 'Please rate your Guruji', data: { booking_id: String(done._id) } });
  return serializeDetail(done, user);
}

export async function reviewBooking(user, id, { rating, comment }) {
  const reviewed = await Booking.findOneAndUpdate(
    { _id: id, user_id: user._id, status: S.COMPLETED, 'review.rating': { $exists: false } },
    { $set: { review: { rating, comment: comment || '', created_at: new Date() } } },
    { new: true }
  );
  if (!reviewed) {
    const b = await Booking.findOne({ _id: id, user_id: user._id }).select('status review').lean();
    if (!b) throw ApiError.notFound('Booking not found');
    if (b.review?.rating) throw ApiError.conflict('You have already reviewed this booking');
    throw ApiError.conflict('You can review only after the pooja is completed');
  }

  // one atomic update keeps sum, count and average consistent under concurrent reviews
  await GurujiProfile.updateOne(
    { user_id: reviewed.guruji_id },
    [
      { $set: { rating_sum: { $add: ['$rating_sum', rating] }, rating_count: { $add: ['$rating_count', 1] } } },
      { $set: { rating_avg: { $round: [{ $divide: ['$rating_sum', '$rating_count'] }, 2] } } },
    ]
  );
  return serializeDetail(reviewed, user);
}

// ---------------------------------------------------------------- admin
export async function reassignBooking(adminId, id, { guruji_id, reason }) {
  const b = await Booking.findById(id).select('+start_otp');
  if (!b) throw ApiError.notFound('Booking not found');
  if (b.status !== S.CONFIRMED) throw ApiError.conflict('Only CONFIRMED bookings can be reassigned');
  if (String(b.guruji_id) === String(guruji_id)) throw ApiError.badRequest('Booking already belongs to this Guruji');

  const settings = await getSettings();
  const [profile, gurujiUser, offer] = await Promise.all([
    GurujiProfile.findOne({ user_id: guruji_id, kyc_status: KYC_STATUS.VERIFIED, ...listingFilter(settings) }).lean(),
    User.findOne({ _id: guruji_id, role: ROLES.GURUJI, is_active: true }).select('_id').lean(),
    GurujiPooja.findOne({ guruji_id, pooja_id: b.pooja_id, is_active: true }).lean(),
  ]);
  if (!profile || !gurujiUser || !offer) throw ApiError.badRequest('That Guruji cannot take this pooja');
  if (await AvailabilityBlock.exists({ guruji_id, date: b.date, slot: { $in: [b.slot, BLOCK_SLOTS.FULL] } }))
    throw ApiError.conflict('That Guruji has blocked this date');

  // keep the family's OTP, re-key the offline check for the new Guruji
  const salt = crypto.randomBytes(8).toString('hex');
  const hash = crypto.createHash('sha256').update(salt + b.start_otp).digest('hex');

  let updated;
  try {
    updated = await Booking.findOneAndUpdate(
      { _id: b._id, status: S.CONFIRMED, guruji_id: b.guruji_id },
      {
        $set: { guruji_id, needs_reassignment: false, start_otp_salt: salt, start_otp_hash: hash, start_attempts: 0 },
        $push: {
          reassignments: { from_guruji_id: b.guruji_id, to_guruji_id: guruji_id, by: adminId, reason: reason || '', at: new Date() },
        },
      },
      { new: true }
    );
  } catch (err) {
    if (err.code === 11000) throw ApiError.conflict('That Guruji already has a booking in this slot');
    throw err;
  }
  if (!updated) throw ApiError.conflict('Booking was just updated. Please refresh');

  await Promise.all([
    notify(b.guruji_id, { title: 'Booking reassigned', body: `Your booking on ${b.date} was reassigned`, data: { booking_id: String(b._id) } }),
    notify(guruji_id, { title: 'New booking', body: `A booking on ${b.date} was assigned to you`, data: { booking_id: String(b._id) } }),
    notify(b.user_id, { title: 'Guruji changed', body: 'Your pooja has been assigned to another Guruji', data: { booking_id: String(b._id) } }),
  ]);
  return { id: updated._id, guruji_id: updated.guruji_id, status: updated.status };
}

export { SLOT_HOLDING_STATUSES };
