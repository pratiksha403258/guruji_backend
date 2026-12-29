// import crypto from 'crypto';
// import { Booking } from '../models/Booking.model.js';
// import { GurujiProfile } from '../models/GurujiProfile.model.js';
// import { GurujiPooja } from '../models/GurujiPooja.model.js';
// import { Pooja } from '../models/Pooja.model.js';
// import { Locality } from '../models/Locality.model.js';
// import { AvailabilityBlock } from '../models/AvailabilityBlock.model.js';
// import { User } from '../models/User.model.js';
// import { Payment } from '../models/Payment.model.js';
// import { ApiError } from '../utils/ApiError.js';
// import { env } from '../config/env.js';
// import {
//   BOOKING_STATUS as S,
//   PAYMENT_STATUS as P,
//   BLOCK_SLOTS,
//   KYC_STATUS,
//   ROLES,
//   BOOKING_LIMITS,
//   SLOT_HOLDING_STATUSES,
//   PAYMENT_METHOD,
// } from '../config/constants.js';
// import { addDays, slotStartAt, todayIST } from '../utils/date.js';
// import { getPagination, paged } from '../utils/pagination.js';
// import { getSettings, listingFilter } from './settings.service.js';
// import * as payments from './payment.service.js';
// import { notify } from './notification.service.js';
// import { sendBookingOtpSms } from './sms.service.js';
// import { handleSubscriptionWebhook } from './subscription.service.js';
// import * as storage from './storage.service.js';

// // ---------------------------------------------------------------- helpers
// export function assertDateBookable(date) {
//   const today = todayIST();
//   if (date < today) throw ApiError.badRequest('Date is in the past');
//   if (date > addDays(today, BOOKING_LIMITS.MAX_DAYS_AHEAD)) throw ApiError.badRequest('Date is too far ahead');
// }

// export const slotTooSoon = (date, slot) =>
//   slotStartAt(date, slot).getTime() - Date.now() < BOOKING_LIMITS.MIN_LEAD_HOURS * 3600 * 1000;

// /** Free slots whose payment window ran out. Safe to call from anywhere, any number of times. */
// export async function releaseExpiredLocks(extra = {}) {
//   const res = await Booking.updateMany(
//     { status: S.PENDING_PAYMENT, lock_expires_at: { $lt: new Date() }, ...extra },
//     { $set: { status: S.EXPIRED, slot_active: false, 'payment.status': P.FAILED } }
//   );
//   return res.modifiedCount;
// }

// const acceptDeadline = () => new Date(Date.now() + BOOKING_LIMITS.ACCEPT_WINDOW_MINUTES * 60 * 1000);

// // Start OTP: always a fresh random 4-digit code, generated only when the Guruji confirms he has arrived (see markArrival)
// const newOtp = () => {
//   const otp = String(crypto.randomInt(1000, 10000));
//   const salt = crypto.randomBytes(8).toString('hex');
//   return { otp, salt, hash: crypto.createHash('sha256').update(salt + otp).digest('hex') };
// };

// const sameOtp = (given, expected) => {
//   const a = Buffer.from(String(given ?? '').trim());
//   const b = Buffer.from(String(expected ?? '').trim());
//   return a.length === b.length && crypto.timingSafeEqual(a, b);
// };

// const isParticipant = (b, userId) => [String(b.user_id), String(b.guruji_id)].includes(String(userId));

// // ---- start-OTP lockout: 5 wrong tries -> locked for START_OTP_LOCK_MINUTES -> attempts reset automatically ----
// // false (default): the OTP the family already sees keeps working after the cooldown, only the attempts are reset.
// // true: a NEW random OTP is issued when the lock ends (the family must refresh their screen to see it, so the old one stops working).
// const NEW_OTP_AFTER_LOCK = false;

// function startLockedError(until) {
//   const secs = Math.max(1, Math.ceil((new Date(until).getTime() - Date.now()) / 1000));
//   return new ApiError(429, `Too many wrong OTP attempts. Try again in ${Math.ceil(secs / 60)} minute(s)`, {
//     retry_after_seconds: secs,
//     locked_until: until,
//   });
// }

// /**
//  * Runs BEFORE every OTP check. If the cooldown has ended, attempts go back to 0 and the lock is cleared
//  * (the OTP itself is kept unless NEW_OTP_AFTER_LOCK is true). Atomic, so only one caller does it.
//  * Also heals a booking stuck with attempts at the maximum but no lock time (left by the old permanent-lock code),
//  * which would otherwise re-lock on the very next wrong try.
//  */
// async function unlockStartOtpIfDue(id) {
//   const fresh = NEW_OTP_AFTER_LOCK ? newOtp() : null;
//   const reset = await Booking.findOneAndUpdate(
//     {
//       _id: id,
//       status: S.CONFIRMED,
//       $or: [
//         { start_locked_until: { $lte: new Date() } },
//         { start_locked_until: null, start_attempts: { $gte: BOOKING_LIMITS.MAX_START_OTP_ATTEMPTS } },
//       ],
//     },
//     {
//       $set: {
//         start_attempts: 0,
//         start_locked_until: null,
//         ...(fresh && { start_otp: fresh.otp, start_otp_salt: fresh.salt, start_otp_hash: fresh.hash }),
//       },
//     },
//     { new: true }
//   );
//   if (reset && fresh) {
//     await notify(reset.user_id, {
//       title: 'New start OTP',
//       body: `Start OTP: ${fresh.otp}. Tell it to the Guruji to begin the pooja`,
//       data: { booking_id: String(reset._id), start_otp: fresh.otp },
//     });
//   }
//   return reset;
// }

// /** Background / list helper: unlock every booking whose lock has ended (optionally only for one person). */
// export async function resetExpiredStartLocks(filter = {}) {
//   const rows = await Booking.find({ status: S.CONFIRMED, start_locked_until: { $lte: new Date() }, ...filter })
//     .select('_id')
//     .limit(100)
//     .lean();
//   for (const { _id } of rows) await unlockStartOtpIfDue(_id);
//   return rows.length;
// }
// const reviewView = (r) => ({
//   rating: r.rating,
//   comment: r.comment ?? '',
//   images: (r.images ?? []).map(storage.photoUrl),
//   created_at: r.created_at,
// });

// const loadMine = async (id, userId, select = '') => {
//   const q = Booking.findById(id);
//   if (select) q.select(select);
//   const b = await q;
//   if (!b || !isParticipant(b, userId)) throw ApiError.notFound('Booking not found');
//   return b;
// };

// // ---------------------------------------------------------------- create
// export async function createBooking(user, body) {
//   const { guruji_id, pooja_id, locality_id, date, slot, with_samagri, address, notes, pay_advance } = body;

//   assertDateBookable(date);
//   if (slotTooSoon(date, slot))
//     throw ApiError.badRequest(`Bookings must be made at least ${BOOKING_LIMITS.MIN_LEAD_HOURS} hours before the slot`);
//   if (String(guruji_id) === String(user._id)) throw ApiError.badRequest('Invalid Guruji');

//   const settings = await getSettings();

//   const [profile, gurujiUser, offer, pooja, locality] = await Promise.all([
//     GurujiProfile.findOne({
//       user_id: guruji_id,
//       kyc_status: KYC_STATUS.VERIFIED,
//       service_locality_ids: locality_id,
//       ...listingFilter(settings),
//     }).lean(),
//     User.findOne({ _id: guruji_id, role: ROLES.GURUJI, is_active: true }).select('_id').lean(),
//     GurujiPooja.findOne({ guruji_id, pooja_id, is_active: true }).lean(),
//     Pooja.findOne({ _id: pooja_id, is_active: true }).lean(),
//     Locality.findOne({ _id: locality_id, is_active: true }).lean(),
//   ]);
//   if (!pooja || !locality) throw ApiError.notFound('Pooja or locality not found');
//   if (!profile || !gurujiUser || !offer) throw ApiError.badRequest('This Guruji is not available for the selected pooja or area');

//   // Housekeeping + abuse guard
//   await releaseExpiredLocks({ guruji_id, date, slot });

//   if (await AvailabilityBlock.exists({ guruji_id, date, slot: { $in: [slot, BLOCK_SLOTS.FULL] } }))
//     throw ApiError.conflict('This Guruji is not available on the selected date and slot');

//   // ---- price snapshot ----
//   const dakshina = with_samagri ? offer.fee_with_samagri : offer.fee_without_samagri;

//   // Normally the family chooses COD or ONLINE later, on verify-payment. The legacy flag pay_advance=false ("pay later") means COD up front.
//   const method = pay_advance === false ? PAYMENT_METHOD.COD : PAYMENT_METHOD.ONLINE;
//   const isCod = method === PAYMENT_METHOD.COD;

//   // COD: nothing is charged online. The whole dakshina is paid to the Guruji after the pooja.
//   const advance_token = isCod ? 0 : Math.min(settings.advance_token, dakshina);
//   const convenience_fee = isCod ? 0 : settings.convenience_fee;
//   const pay_online = advance_token + convenience_fee;

//   let booking;
//   try {
//     booking = await Booking.create({
//       user_id: user._id,
//       guruji_id,
//       pooja_id,
//       locality_id,
//       date,
//       slot,
//       with_samagri,
//       address,
//       notes,
//       price_snapshot: { dakshina, advance_token, convenience_fee, pay_online, balance_due: dakshina - advance_token },
//       payment: { method },
//       status: S.PENDING_PAYMENT,
//       slot_active: true,
//       lock_expires_at: new Date(Date.now() + env.SLOT_LOCK_MINUTES * 60 * 1000),
//     });
//   } catch (err) {
//     // The unique partial index decided: someone else holds this slot
//     if (err.code === 11000) throw ApiError.conflict('Sorry, this slot was just booked by someone else');
//     throw err;
//   }

//   // Cash on delivery chosen up front: no order, no checkout, the request goes straight to the Guruji
//   if (isCod) {
//     const confirmed = await confirmCod(booking);
//     return { booking: await serializeDetail(confirmed, user), checkout: null };
//   }

//   // Nothing to collect online (both fees configured as 0): confirm straight away
//   if (pay_online <= 0) {
//     const confirmed = await markPaid(booking, { payment_id: 'free', source: 'free' });
//     return { booking: await serializeDetail(confirmed, user), checkout: null };
//   }

//   let checkout;
//   try {
//     checkout = await payments.createOrder({ booking, amount: pay_online });
//   } catch (err) {
//     await Booking.updateOne({ _id: booking._id }, { $set: { status: S.EXPIRED, slot_active: false } });
//     throw err;
//   }
//   await Booking.updateOne({ _id: booking._id }, { $set: { 'payment.order_id': checkout.order_id } });
//   const fresh = await Booking.findById(booking._id);

//   return {
//     booking: await serializeDetail(fresh, user),
//     checkout: { ...checkout, lock_expires_at: booking.lock_expires_at },
//   };
// }

// // ---------------------------------------------------------------- payment confirmation
// /** Audit row + notifications once the online payment is received. The booking now waits for the Guruji. */
// async function onPaid(booking, { payment_id, source }) {
//   await payments.logPayment({
//     booking_id: booking._id,
//     user_id: booking.user_id,
//     type: 'PAYMENT',
//     provider: env.PAYMENT_MODE,
//     order_id: booking.payment.order_id,
//     payment_id,
//     amount: booking.price_snapshot.pay_online,
//     status: 'PAID',
//     note: source,
//   });
//   await Promise.all([
//     notify(booking.guruji_id, {
//       title: 'New booking request',
//       body: `New pooja request on ${booking.date}. Please accept within ${BOOKING_LIMITS.ACCEPT_WINDOW_MINUTES / 60} hours`,
//       data: { booking_id: String(booking._id) },
//     }),
//     notify(booking.user_id, {
//       title: 'Request sent to the Guruji',
//       body: `Payment received. Waiting for the Guruji to confirm your booking on ${booking.date}`,
//       data: { booking_id: String(booking._id) },
//     }),
//   ]);
// }

// /**
//  * Turn a paid PENDING_PAYMENT booking into AWAITING_GURUJI (the Guruji still has to accept). Idempotent and safe against races:
//  * both the app callback and the Razorpay webhook may arrive, in any order, more than once.
//  */
// export async function markPaid(booking, { payment_id, source }) {
//   const paidFields = {
//     'payment.status': P.PAID,
//     'payment.payment_id': payment_id,
//     'payment.paid_at': new Date(),
//   };

//   const confirmed = await Booking.findOneAndUpdate(
//     { _id: booking._id, status: S.PENDING_PAYMENT },
//     { $set: { ...paidFields, status: S.AWAITING_GURUJI, accept_expires_at: acceptDeadline(), lock_expires_at: null } },
//     { new: true }
//   );

//   if (confirmed) {
//     await onPaid(confirmed, { payment_id, source });
//     return confirmed;
//   }

//   const current = await Booking.findById(booking._id);
//   if ([S.AWAITING_GURUJI, S.CONFIRMED, S.STARTED, S.COMPLETED].includes(current.status)) return current; // duplicate callback

//   // Money arrived but the lock had already been released. Try to take the slot back.
//   if (current.status === S.EXPIRED) {
//     try {
//       const revived = await Booking.findOneAndUpdate(
//         { _id: current._id, status: S.EXPIRED },
//         { $set: { ...paidFields, status: S.AWAITING_GURUJI, slot_active: true, accept_expires_at: acceptDeadline(), lock_expires_at: null } },
//         { new: true }
//       );
//       if (revived) {
//         await onPaid(revived, { payment_id, source });
//         return revived;
//       }
//     } catch (err) {
//       if (err.code !== 11000) throw err; // slot was taken meanwhile
//     }
//   }

//   // Cannot honour the booking: give the money back
//   await Booking.updateOne({ _id: current._id }, { $set: paidFields });
//   const withPayment = await Booking.findById(current._id);
//   const r = await payments.refund({ booking: withPayment, amount: current.price_snapshot.pay_online, note: 'slot no longer available' });
//   await Booking.updateOne(
//     { _id: current._id },
//     {
//       $set: {
//         'payment.status': r.ok ? P.REFUNDED : P.PAID,
//         'payment.refunded_amount': r.amount,
//         'payment.refund_id': r.refund_id,
//         'payment.refund_failed': !r.ok,
//       },
//     }
//   );
//   throw ApiError.conflict('The slot is no longer available. Your payment will be refunded');
// }

// // ---------------------------------------------------------------- cash on delivery ("pay later")
// /**
//  * The family chose to pay the Guruji in cash: NOTHING is charged online (no advance token, no convenience fee).
//  * PENDING_PAYMENT -> AWAITING_GURUJI in one atomic step, the price snapshot is rewritten to "all of the dakshina is due to the Guruji".
//  * Idempotent: a double tap returns the booking as it is. Used by verify-payment (payment_method COD) and by POST /bookings with the legacy pay_advance=false.
//  */
// export async function confirmCod(booking) {
//   const dakshina = booking.price_snapshot.dakshina;
//   const confirmed = await Booking.findOneAndUpdate(
//     {
//       _id: booking._id,
//       user_id: booking.user_id,
//       status: S.PENDING_PAYMENT,
//       lock_expires_at: { $gt: new Date() }, // no money is at stake, so an expired hold is never revived
//       'payment.status': P.CREATED,
//     },
//     {
//       $set: {
//         status: S.AWAITING_GURUJI,
//         accept_expires_at: acceptDeadline(),
//         lock_expires_at: null,
//         'payment.method': PAYMENT_METHOD.COD,
//         'payment.status': P.COD_PENDING,
//         'price_snapshot.advance_token': 0,
//         'price_snapshot.convenience_fee': 0,
//         'price_snapshot.pay_online': 0,
//         'price_snapshot.balance_due': dakshina,
//       },
//     },
//     { new: true }
//   );

//   if (confirmed) {
//     await onCodChosen(confirmed);
//     return confirmed;
//   }

//   const current = await Booking.findById(booking._id);
//   if (!current) throw ApiError.notFound('Booking not found');
//   const sent = [S.AWAITING_GURUJI, S.CONFIRMED, S.STARTED, S.COMPLETED].includes(current.status);
//   if (sent && current.payment?.method === PAYMENT_METHOD.COD) return current; // duplicate tap
//   if (sent) throw ApiError.conflict('This booking is already paid online');
//   if (current.status === S.EXPIRED || current.status === S.PENDING_PAYMENT)
//     throw ApiError.conflict('The slot hold has expired. Please book again');
//   throw ApiError.conflict(`Booking is ${current.status}, the payment method cannot be chosen`);
// }

// async function onCodChosen(booking) {
//   // The gateway order created at booking time will never be used
//   await Payment.updateMany(
//     { booking_id: booking._id, type: 'ORDER', status: 'CREATED' },
//     { $set: { status: 'CANCELLED', note: 'family chose cash on delivery' } }
//   );
//   await payments.logPayment({
//     booking_id: booking._id,
//     user_id: booking.user_id,
//     type: 'PAYMENT',
//     provider: 'cod',
//     order_id: booking.payment.order_id,
//     amount: booking.price_snapshot.dakshina, // rupees the Guruji has to collect
//     status: 'COD_PENDING',
//     note: 'cash on delivery: nothing charged online',
//   });
//   await Promise.all([
//     notify(booking.guruji_id, {
//       title: 'New booking request (cash payment)',
//       body: `New pooja request on ${booking.date}. The family will pay ₹${booking.price_snapshot.dakshina} to you directly. Please accept within ${BOOKING_LIMITS.ACCEPT_WINDOW_MINUTES / 60} hours`,
//       data: { booking_id: String(booking._id) },
//     }),
//     notify(booking.user_id, {
//       title: 'Request sent to the Guruji',
//       body: `Nothing was charged. Pay ₹${booking.price_snapshot.dakshina} to the Guruji after the pooja on ${booking.date}. Waiting for the Guruji to confirm`,
//       data: { booking_id: String(booking._id) },
//     }),
//   ]);
// }

// /**
//  * Money was captured online for a booking that is already cash-on-delivery (double device, slow network, webhook after the
//  * user switched to COD). Nobody should be charged twice for one pooja, so give it straight back. Idempotent per payment id.
//  */
// async function refundStrayCapture(booking, { payment_id, order_id, amount }) {
//   if (await Payment.exists({ type: 'REFUND', payment_id, status: 'REFUNDED' })) return true;
//   const r = await payments.refund({
//     booking: { _id: booking._id, user_id: booking.user_id, payment: { order_id, payment_id } },
//     amount,
//     note: 'paid online after cash on delivery was chosen',
//   });
//   return r.ok;
// }

// export async function verifyPayment(user, id, body) {
//   const booking = await Booking.findOne({ _id: id, user_id: user._id });
//   if (!booking) throw ApiError.notFound('Booking not found');

//   // Choice 1: cash on delivery. No gateway involved.
//   if (body.payment_method === PAYMENT_METHOD.COD) {
//     const confirmed = await confirmCod(booking);
//     return serializeDetail(confirmed, user);
//   }

//   // Choice 2: online. The Razorpay signature proves the money was paid.
//   const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
//   if (booking.payment.order_id !== razorpay_order_id) throw ApiError.badRequest('Order does not belong to this booking');

//   const ok = payments.verifyCheckoutSignature({
//     order_id: razorpay_order_id,
//     payment_id: razorpay_payment_id,
//     signature: razorpay_signature,
//   });
//   if (!ok) throw ApiError.badRequest('Payment signature verification failed');

//   if (booking.payment.method === PAYMENT_METHOD.COD) {
//     // genuine online payment, but this booking was already switched to cash: refund it instead of keeping it
//     const order = await Payment.findOne({ booking_id: booking._id, type: 'ORDER', order_id: razorpay_order_id }).lean();
//     if (order) await refundStrayCapture(booking, { payment_id: razorpay_payment_id, order_id: razorpay_order_id, amount: order.amount });
//     throw ApiError.conflict('This booking is set to cash on delivery. Your online payment will be refunded');
//   }

//   const confirmed = await markPaid(booking, { payment_id: razorpay_payment_id, source: 'app' });
//   return serializeDetail(confirmed, user);
// }

// /** Razorpay webhook: backup in case the app closes before calling verify-payment */
// export async function handleRazorpayWebhook({ rawBody, signature, event }) {
//   if (!payments.verifyWebhookSignature(rawBody, signature)) throw ApiError.unauthorized('Invalid webhook signature');

//   if (!['payment.captured', 'order.paid'].includes(event?.event)) return { handled: false };
//   const entity = event.payload?.payment?.entity;
//   if (!entity?.order_id) return { handled: false };

//   const booking = await Booking.findOne({ 'payment.order_id': entity.order_id });
//   if (!booking) return { handled: await handleSubscriptionWebhook(entity) }; // not a booking: maybe a Guruji plan purchase
//   if (booking.payment.method === PAYMENT_METHOD.COD) {
//     // the family switched to cash on delivery, but a capture for the old order still arrived: give it back
//     const refunded = await refundStrayCapture(booking, { payment_id: entity.id, order_id: entity.order_id, amount: entity.amount / 100 });
//     return { handled: refunded };
//   }
//   if (entity.amount !== booking.price_snapshot.pay_online * 100) {
//     console.error('Webhook amount mismatch', entity.order_id, entity.amount);
//     return { handled: false };
//   }
//   try {
//     await markPaid(booking, { payment_id: entity.id, source: 'webhook' });
//   } catch (err) {
//     if (err.statusCode !== 409) throw err; // 409 = auto-refunded, nothing more to do
//   }
//   return { handled: true };
// }

// // ---------------------------------------------------------------- read
// const personBrief = (u) => (u ? { id: u._id, full_name: u.full_name ?? null, full_name_mr: u.full_name_mr ?? null } : null);

// function listItem(b, viewerIsGuruji) {
//   const other = viewerIsGuruji ? b.user_id : b.guruji_id;
//   return {
//     id: b._id,
//     status: b.status,
//     date: b.date,
//     slot: b.slot,
//     with_samagri: b.with_samagri,
//     pooja: b.pooja_id && { id: b.pooja_id._id, name: b.pooja_id.name },
//     locality: b.locality_id && { id: b.locality_id._id, name: b.locality_id.name },
//     counterparty: personBrief(other),
//     price_snapshot: b.price_snapshot,
//     payment_method: b.payment?.method || PAYMENT_METHOD.ONLINE,
//     needs_reassignment: b.needs_reassignment || undefined,
//     guruji_arrived: b.status === S.CONFIRMED ? !!b.arrived_at : undefined,
//     // family only: shown from the moment the Guruji taps "arrived: yes" until he starts the pooja with it
//     start_otp: !viewerIsGuruji && b.status === S.CONFIRMED && b.arrived_at ? b.start_otp : undefined,
//     created_at: b.createdAt,
//   };
// }

// export async function listMyBookings(user, query) {
//   const pg = getPagination(query);
//   const isGuruji = user.role === ROLES.GURUJI;
//   await resetExpiredStartLocks(isGuruji ? { guruji_id: user._id } : { user_id: user._id });
//   const filter = isGuruji ? { guruji_id: user._id, status: { $nin: [S.PENDING_PAYMENT, S.EXPIRED] } } : { user_id: user._id };
//   if (query.status) {
//     filter.status = isGuruji ? { $in: [query.status], $nin: [S.PENDING_PAYMENT, S.EXPIRED] } : query.status;
//   }
//   const [rows, total] = await Promise.all([
//     Booking.find(filter)
//       .select('+start_otp')
//       .sort({ createdAt: -1, _id: -1 })
//       .skip(pg.skip)
//       .limit(pg.limit)
//       .populate('pooja_id', 'name')
//       .populate('locality_id', 'name')
//       .populate('user_id', 'full_name full_name_mr')
//       .populate('guruji_id', 'full_name full_name_mr')
//       .lean(),
//     Booking.countDocuments(filter),
//   ]);
//   return paged(rows.map((b) => listItem(b, isGuruji)), total, pg);
// }

// /** Booking detail with privacy rules applied for whoever is looking */
// export async function serializeDetail(booking, viewer) {
//   await unlockStartOtpIfDue(booking._id);
//   const b = await Booking.findById(booking._id)
//     .select('+start_otp +start_otp_salt +start_otp_hash')
//     .populate('pooja_id', 'name samagri_items')
//     .populate('locality_id', 'name pincode')
//     .populate('user_id', 'full_name full_name_mr phone')
//     .populate('guruji_id', 'full_name full_name_mr phone')
//     .lean();

//   const viewerIsGuruji = String(b.guruji_id._id) === String(viewer._id);
//   const active = [S.CONFIRMED, S.STARTED].includes(b.status);
//   const confirmedOrLater = [S.CONFIRMED, S.STARTED, S.COMPLETED].includes(b.status);
//   const other = viewerIsGuruji ? b.user_id : b.guruji_id;

//   const out = {
//     id: b._id,
//     status: b.status,
//     date: b.date,
//     slot: b.slot,
//     with_samagri: b.with_samagri,
//     notes: b.notes,
//     pooja: { id: b.pooja_id._id, name: b.pooja_id.name, samagri_items: b.with_samagri ? undefined : b.pooja_id.samagri_items },
//     locality: { id: b.locality_id._id, name: b.locality_id.name },
//     counterparty: {
//       id: other._id,
//       full_name: other.full_name ?? null,
//       full_name_mr: other.full_name_mr ?? null,
//       phone: active ? other.phone : undefined, // phone only while the booking is live
//     },
//     price_snapshot: b.price_snapshot,
//     payment: {
//       method: b.payment.method || PAYMENT_METHOD.ONLINE,
//       status: b.payment.status,
//       refunded_amount: b.payment.refunded_amount || 0,
//       refund_failed: b.payment.refund_failed || undefined,
//     },
//     lock_expires_at: b.status === S.PENDING_PAYMENT ? b.lock_expires_at : undefined,
//     accept_expires_at: b.status === S.AWAITING_GURUJI ? b.accept_expires_at : undefined,
//     confirmed_at: b.confirmed_at,
//     arrived_at: b.arrived_at || undefined,
//     started_at: b.started_at,
//     completed_at: b.completed_at,
//     cancelled_at: b.cancelled_at,
//     cancel_reason: b.cancel_reason,
//     needs_reassignment: b.needs_reassignment || undefined,
//    review: b.review?.rating ? reviewView(b.review) : undefined,
//     created_at: b.createdAt,
//   };

//   // Address is shared with the Guruji only after payment
//   if (!viewerIsGuruji || confirmedOrLater) out.address = b.address;

//   if (b.status === S.CONFIRMED) {
//     const arrived = !!b.arrived_at;
//     out.guruji_arrived = arrived;
//     if (arrived) {
//       const locked = b.start_locked_until && new Date(b.start_locked_until) > new Date();
//       out.start_locked_until = locked ? b.start_locked_until : undefined; // Guruji is locked out until then
//       out.start_attempts_left = locked ? 0 : Math.max(BOOKING_LIMITS.MAX_START_OTP_ATTEMPTS - (b.start_attempts || 0), 0);
//     }
//     if (viewerIsGuruji) {
//       // Step 1: "Have you arrived at the location?" -> POST /bookings/:id/arrived { arrived: true }.
//       // Step 2: once arrived, he types what the family tells him into POST /bookings/:id/start.
//       // The Guruji gets NOTHING that could reveal the OTP (a salt+hash of a 4-digit code can be cracked in a millisecond).
//       out.arrival_confirmation_required = !arrived;
//       out.start_otp_required = arrived;
//     } else if (arrived) {
//       // Family: the OTP appears only after the Guruji said he arrived, and stays until he starts the pooja with it
//       out.start_otp = b.start_otp;
//     }
//   }
//   return out;
// }

// export async function getBooking(user, id) {
//   const b = await loadMine(id, user._id);
//   if (String(b.guruji_id) === String(user._id) && [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status))
//     throw ApiError.notFound('Booking not found');
//   return serializeDetail(b, user);
// }

// // ---------------------------------------------------------------- cancel
// export async function cancelBooking(user, id, reason) {
//   const b = await loadMine(id, user._id);
//   const byGuruji = String(b.guruji_id) === String(user._id);

//   const allowed = byGuruji ? [S.CONFIRMED] : [S.PENDING_PAYMENT, S.AWAITING_GURUJI, S.CONFIRMED]; // Guruji answers a waiting request via PATCH /:id/status
//   if (!allowed.includes(b.status)) throw ApiError.conflict(`A booking that is ${b.status} cannot be cancelled`);

//   const wasPaid = b.status !== S.PENDING_PAYMENT;
//   const notAccepted = b.status === S.AWAITING_GURUJI; // Guruji never confirmed: nobody is at fault, refund everything
//   const { advance_token, pay_online } = b.price_snapshot;
//   const hoursLeft = (slotStartAt(b.date, b.slot).getTime() - Date.now()) / 3600000;

//   let refundAmount = 0;
//   let compensation = 0;
//   if (wasPaid) {
//     if (byGuruji || notAccepted) refundAmount = pay_online; // Guruji cancels / declines, or family withdraws before acceptance: everything back
//     else if (hoursLeft >= BOOKING_LIMITS.CANCEL_FREE_HOURS) refundAmount = advance_token; // early: token back, platform fee kept
//     else compensation = advance_token; // late: token goes to the Guruji
//   }

//   // Atomic status flip so a double tap can never refund twice
//   const cancelled = await Booking.findOneAndUpdate(
//     { _id: b._id, status: b.status },
//     {
//       $set: {
//         status: byGuruji ? S.CANCELLED_BY_GURUJI : S.CANCELLED_BY_USER,
//         slot_active: false,
//         cancelled_at: new Date(),
//         cancelled_by: user._id,
//         cancel_reason: reason || null,
//         guruji_compensation: compensation,
//         needs_reassignment: byGuruji && !notAccepted,
//         lock_expires_at: null,
//       },
//     },
//     { new: true }
//   );
//   if (!cancelled) throw ApiError.conflict('Booking was just updated. Please refresh');

//   if (refundAmount > 0) {
//     const r = await payments.refund({
//       booking: cancelled,
//       amount: refundAmount,
//       note: byGuruji ? 'cancelled by Guruji' : notAccepted ? 'cancelled by user before Guruji accepted' : 'cancelled by user (>=24h)',
//     });
//     await Booking.updateOne(
//       { _id: cancelled._id },
//       {
//         $set: {
//           'payment.status': r.ok ? (r.amount >= pay_online ? P.REFUNDED : P.PARTIALLY_REFUNDED) : P.PAID,
//           'payment.refunded_amount': r.amount,
//           'payment.refund_id': r.refund_id,
//           'payment.refund_failed': !r.ok,
//         },
//       }
//     );
//   } else if (!wasPaid || b.payment?.method === PAYMENT_METHOD.COD) {
//     // nothing was ever collected online (unpaid lock, or cash on delivery): the payment is void
//     await Booking.updateOne({ _id: cancelled._id }, { $set: { 'payment.status': P.FAILED } });
//   }
//   await Booking.updateOne({ _id: cancelled._id }, { $set: { accept_expires_at: null } });

//   await notify(byGuruji ? b.user_id : b.guruji_id, {
//     title: 'Booking cancelled',
//     body: `The booking on ${b.date} was cancelled`,
//     data: { booking_id: String(b._id) },
//   });
//   return serializeDetail(cancelled, user);
// }

// // ---------------------------------------------------------------- Guruji accepts / declines
// /** The Guruji accepts a paid request: the booking becomes CONFIRMED. No OTP yet, it is created when he marks "arrived" (markArrival). */
// export async function acceptBooking(user, id) {
//   const accepted = await Booking.findOneAndUpdate(
//     { _id: id, guruji_id: user._id, status: S.AWAITING_GURUJI, accept_expires_at: { $gt: new Date() } },
//     { $set: { status: S.CONFIRMED, confirmed_at: new Date(), accepted_at: new Date(), accept_expires_at: null } },
//     { new: true }
//   );

//   if (!accepted) {
//     const b = await Booking.findOne({ _id: id, guruji_id: user._id }).select('status').lean();
//     if (!b || [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status)) throw ApiError.notFound('Booking not found');
//     if (b.status === S.AWAITING_GURUJI) {
//       await expireUnaccepted(); // deadline passed but the job has not run yet: cancel + refund now
//       throw ApiError.conflict('The time to accept this booking has passed. The family has been refunded');
//     }
//     throw ApiError.conflict(`Booking is ${b.status}, it cannot be accepted`);
//   }

//   await notify(accepted.user_id, {
//     title: 'Guruji confirmed your booking',
//     body: `Your booking on ${accepted.date} is confirmed. You will get the start OTP when the Guruji reaches your location`,
//     data: { booking_id: String(accepted._id) },
//   });
//   return serializeDetail(accepted, user);
// }

// /**
//  * "Have you arrived at the location?" (Guruji, booking must be CONFIRMED).
//  *  - arrived: true  -> a fresh random OTP is created NOW, saved, and becomes visible to the family (detail + list + SMS + push).
//  *                      It stays visible until the Guruji enters it in POST /:id/start. Calling again keeps the same OTP.
//  *  - arrived: false -> nothing happens, no OTP exists and the family sees nothing.
//  */
// export async function markArrival(user, id, { arrived }) {
//   const b = await Booking.findOne({ _id: id, guruji_id: user._id }).select('status arrived_at').lean();
//   if (!b || [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status)) throw ApiError.notFound('Booking not found');
//   if (b.status !== S.CONFIRMED) throw ApiError.conflict(`Booking is ${b.status}, arrival cannot be marked`);

//   if (!arrived || b.arrived_at) return serializeDetail(b, user); // "No", or "Yes" tapped twice: OTP unchanged

//   const otp = newOtp();
//   const updated = await Booking.findOneAndUpdate(
//     { _id: id, guruji_id: user._id, status: S.CONFIRMED, arrived_at: null },
//     { $set: { arrived_at: new Date(), start_otp: otp.otp, start_otp_salt: otp.salt, start_otp_hash: otp.hash, start_attempts: 0, start_locked_until: null } },
//     { new: true }
//   );
//   if (!updated) return serializeDetail(await Booking.findById(id), user); // lost a race with a double tap or a cancel

//   const customer = await User.findById(updated.user_id).select('phone').lean();
//   const sms = customer?.phone ? await sendBookingOtpSms(customer.phone, otp.otp) : 'skipped';
//   await notify(updated.user_id, {
//     title: 'Your Guruji has arrived',
//     body: `Start OTP: ${otp.otp}. Tell it to the Guruji to begin the pooja`,
//     data: { booking_id: String(updated._id), start_otp: otp.otp },
//   });
//   return { ...(await serializeDetail(updated, user)), customer_otp_sms: sms };
// }

// /**
//  * Customer polls this (GET /bookings/:id/otp): { guruji_arrived, start_otp }.
//  * start_otp is null until the Guruji taps "arrived: yes"; then the same OTP every call until the pooja starts.
//  */
// export async function getStartOtp(user, id) {
//   await unlockStartOtpIfDue(id);
//   const b = await Booking.findOne({ _id: id, user_id: user._id }).select('+start_otp').lean();
//   if (!b) throw ApiError.notFound('Booking not found');
//   const show = b.status === S.CONFIRMED && !!b.arrived_at && !!b.start_otp;
//   const locked = b.start_locked_until && new Date(b.start_locked_until) > new Date();
//   return {
//     booking_id: b._id,
//     status: b.status,
//     guruji_arrived: !!b.arrived_at,
//     start_otp: show ? b.start_otp : null,
//     start_locked_until: locked ? b.start_locked_until : null,
//   };
// }

// /**
//  * GET /bookings/:id/arrived  -  "has the Guruji arrived?" for either side.
//  * Customer: { guruji_arrived, arrived_at, start_otp }  (start_otp only from "arrived: yes" until the pooja starts)
//  * Guruji:   { guruji_arrived, arrived_at, arrival_confirmation_required, start_otp_required }  (never the OTP)
//  */
// export async function getArrival(user, id) {
//   await unlockStartOtpIfDue(id);
//   const b = await Booking.findById(id).select('+start_otp').lean();
//   if (!b || !isParticipant(b, user._id)) throw ApiError.notFound('Booking not found');
//   const isGuruji = String(b.guruji_id) === String(user._id);
//   if (isGuruji && [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status)) throw ApiError.notFound('Booking not found');

//   const arrived = !!b.arrived_at;
//   const live = b.status === S.CONFIRMED;
//   const out = { booking_id: b._id, status: b.status, guruji_arrived: arrived, arrived_at: b.arrived_at || null };
//   if (isGuruji) {
//     out.arrival_confirmation_required = live && !arrived; // show the "Have you arrived? Yes / No" prompt
//     out.start_otp_required = live && arrived; // show the "Enter OTP" screen
//   } else {
//     out.start_otp = live && arrived && b.start_otp ? b.start_otp : null;
//   }
//   return out;
// }

// /** Full refund of the online payment for a request that never became CONFIRMED. Never throws. */
// async function refundUnaccepted(booking, note) {
//   const amount = booking.price_snapshot.pay_online;
//   if (amount <= 0) {
//     // cash on delivery: there is nothing to give back, just close the payment
//     if (booking.payment?.method === PAYMENT_METHOD.COD)
//       await Booking.updateOne({ _id: booking._id }, { $set: { 'payment.status': P.FAILED } });
//     return;
//   }
//   const r = await payments.refund({ booking, amount, note });
//   await Booking.updateOne(
//     { _id: booking._id },
//     {
//       $set: {
//         'payment.status': r.ok ? P.REFUNDED : P.PAID,
//         'payment.refunded_amount': r.amount,
//         'payment.refund_id': r.refund_id,
//         'payment.refund_failed': !r.ok,
//       },
//     }
//   );
// }

// /** The Guruji denies a request that is still waiting: status DENIED, slot freed, family refunded in full. */
// export async function denyBooking(user, id, reason) {
//   const denied = await Booking.findOneAndUpdate(
//     { _id: id, guruji_id: user._id, status: S.AWAITING_GURUJI },
//     {
//       $set: {
//         status: S.DENIED,
//         slot_active: false,
//         cancelled_at: new Date(),
//         cancelled_by: user._id,
//         cancel_reason: reason || 'Denied by Guruji',
//         accept_expires_at: null,
//       },
//     },
//     { new: true }
//   );
//   if (!denied) {
//     const b = await Booking.findOne({ _id: id, guruji_id: user._id }).select('status').lean();
//     if (!b || [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status)) throw ApiError.notFound('Booking not found');
//     throw ApiError.conflict(`Booking is ${b.status}, it cannot be denied`);
//   }
//   await refundUnaccepted(denied, 'denied by Guruji');
//   await notify(denied.user_id, {
//     title: 'Booking denied',
//     body: `The Guruji could not take your booking on ${denied.date}. Your payment is being refunded. Please book another Guruji`,
//     data: { booking_id: String(denied._id) },
//   });
//   return serializeDetail(denied, user);
// }

// /** Single entry point for the Guruji's answer: status CONFIRMED (accept) or DENIED */
// export const respondToBooking = (user, id, { status, reason }) =>
//   status === S.CONFIRMED ? acceptBooking(user, id) : denyBooking(user, id, reason);

// /** Paid requests the Guruji ignored past the deadline: cancel, free the slot, refund everything. Idempotent. */
// export async function expireUnaccepted() {
//   const due = await Booking.find({ status: S.AWAITING_GURUJI, accept_expires_at: { $lt: new Date() } }).select('_id').lean();
//   let n = 0;
//   for (const { _id } of due) {
//     const b = await Booking.findOneAndUpdate(
//       { _id, status: S.AWAITING_GURUJI, accept_expires_at: { $lt: new Date() } },
//       { $set: { status: S.NOT_ACCEPTED, slot_active: false, cancelled_at: new Date(), cancel_reason: 'Guruji did not respond in time', accept_expires_at: null } },
//       { new: true }
//     );
//     if (!b) continue; // accepted or cancelled in the meantime
//     n += 1;
//     await refundUnaccepted(b, 'Guruji did not accept in time');
//     await Promise.all([
//       notify(b.user_id, { title: 'Booking not confirmed', body: `The Guruji did not confirm in time. Your payment is being refunded. Please book another Guruji`, data: { booking_id: String(_id) } }),
//       notify(b.guruji_id, { title: 'Booking expired', body: `You did not accept the request for ${b.date} in time, so it was cancelled`, data: { booking_id: String(_id) } }),
//     ]);
//   }
//   return n;
// }

// // ---------------------------------------------------------------- start / complete / review
// export async function startBooking(user, id, { otp, started_at }) {
//   await unlockStartOtpIfDue(id); // cooldown over? attempts are reset BEFORE the OTP is checked
//   const b = await Booking.findOne({ _id: id, guruji_id: user._id }).select('+start_otp');
//   if (!b) throw ApiError.notFound('Booking not found');
//   if (b.status !== S.CONFIRMED) throw ApiError.conflict(`Booking is ${b.status}, it cannot be started`);
//   if (!b.arrived_at || !b.start_otp) throw ApiError.conflict('Confirm that you have arrived at the location first');
//   if (b.start_locked_until && b.start_locked_until > new Date()) throw startLockedError(b.start_locked_until);

//   if (!sameOtp(otp, b.start_otp)) {
//     const max = BOOKING_LIMITS.MAX_START_OTP_ATTEMPTS;
//     const lockUntil = new Date(Date.now() + BOOKING_LIMITS.START_OTP_LOCK_MINUTES * 60 * 1000);
//     // one atomic step: count the wrong try and, if it was the last allowed one, start the lock
//     const upd = await Booking.findOneAndUpdate(
//       { _id: b._id, status: S.CONFIRMED },
//       [
//         { $set: { start_attempts: { $add: [{ $ifNull: ['$start_attempts', 0] }, 1] } } },
//         { $set: { start_locked_until: { $cond: [{ $gte: ['$start_attempts', max] }, lockUntil, '$start_locked_until'] } } },
//       ],
//       { new: true }
//     );
//     if (upd?.start_locked_until && upd.start_attempts >= max) throw startLockedError(upd.start_locked_until);
//     throw ApiError.badRequest(`Incorrect OTP. ${Math.max(max - (upd?.start_attempts ?? 0), 0)} attempt(s) left`);
//   }

//   // The Guruji app may have verified offline; accept its timestamp only if it is believable
//   let startedAt = new Date();
//   if (started_at) {
//     const t = new Date(started_at);
//     if (!Number.isNaN(t.getTime()) && t <= new Date(Date.now() + 5 * 60 * 1000) && t >= b.confirmed_at) startedAt = t;
//   }

//   const started = await Booking.findOneAndUpdate(
//     { _id: b._id, status: S.CONFIRMED },
//     { $set: { status: S.STARTED, started_at: startedAt } },
//     { new: true }
//   );
//   if (!started) throw ApiError.conflict('Booking was just updated. Please refresh');
//   await notify(b.user_id, { title: 'Pooja started', body: 'Your Guruji has started the pooja', data: { booking_id: String(b._id) } });
//   return serializeDetail(started, user);
// }

// export async function completeBooking(user, id) {
//   const done = await Booking.findOneAndUpdate(
//     { _id: id, guruji_id: user._id, status: S.STARTED },
//     { $set: { status: S.COMPLETED, completed_at: new Date() } },
//     { new: true }
//   );
//   if (!done) {
//     const exists = await Booking.exists({ _id: id, guruji_id: user._id });
//     if (!exists) throw ApiError.notFound('Booking not found');
//     throw ApiError.conflict('Only a started booking can be completed');
//   }
//   await GurujiProfile.updateOne({ user_id: user._id }, { $inc: { total_poojas_completed: 1 } });
//   await notify(done.user_id, { title: 'Pooja completed', body: 'Please rate your Guruji', data: { booking_id: String(done._id) } });
//   return serializeDetail(done, user);
// }

// export async function reviewBooking(user, id, { rating, comment }, files = []) {
//   const images = [];
//   let reviewed;
//   try {
//     for (const file of files) images.push(await storage.savePhoto(file));

//     reviewed = await Booking.findOneAndUpdate(
//       { _id: id, user_id: user._id, status: S.COMPLETED, 'review.rating': { $exists: false } },
//       { $set: { review: { rating, comment: comment || '', images, created_at: new Date() } } },
//       { new: true }
//     );
//     if (!reviewed) {
//       const b = await Booking.findOne({ _id: id, user_id: user._id }).select('status review').lean();
//       if (!b) throw ApiError.notFound('Booking not found');
//       if (b.review?.rating) throw ApiError.conflict('You have already reviewed this booking');
//       throw ApiError.conflict('You can review only after the pooja is completed');
//     }
//   } catch (err) {
//     await Promise.all(images.map(storage.removePhoto)); // don't leave unused files behind
//     throw err;
//   }

//   await GurujiProfile.updateOne(
//     { user_id: reviewed.guruji_id },
//     [
//       { $set: { rating_sum: { $add: ['$rating_sum', rating] }, rating_count: { $add: ['$rating_count', 1] } } },
//       { $set: { rating_avg: { $round: [{ $divide: ['$rating_sum', '$rating_count'] }, 2] } } },
//     ]
//   );
//   return serializeDetail(reviewed, user);
// }

// /** GET /bookings/:id/review  -  the review of one booking, for the customer or the Guruji */
// export async function getBookingReview(user, id) {
//   const b = await Booking.findById(id).select('user_id guruji_id status review').lean();
//   if (!b || !isParticipant(b, user._id)) throw ApiError.notFound('Booking not found');
//   const isGuruji = String(b.guruji_id) === String(user._id);
//   if (isGuruji && [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status)) throw ApiError.notFound('Booking not found');

//   const review = b.review?.rating ? reviewView(b.review) : null;
//   // const review = b.review?.rating
//   //   ? { rating: b.review.rating, comment: b.review.comment ?? '', created_at: b.review.created_at }
//   //   : null;
//   return {
//     booking_id: b._id,
//     status: b.status,
//     reviewed: !!review,
//     can_review: !isGuruji && b.status === S.COMPLETED && !review,
//     review,
//   };
// }

// // ---------------------------------------------------------------- admin
// export async function reassignBooking(adminId, id, { guruji_id, reason }) {
//   const b = await Booking.findById(id);
//   if (!b) throw ApiError.notFound('Booking not found');
//   if (b.status !== S.CONFIRMED) throw ApiError.conflict('Only CONFIRMED bookings can be reassigned');
//   if (String(b.guruji_id) === String(guruji_id)) throw ApiError.badRequest('Booking already belongs to this Guruji');

//   const settings = await getSettings();
//   const [profile, gurujiUser, offer] = await Promise.all([
//     GurujiProfile.findOne({ user_id: guruji_id, kyc_status: KYC_STATUS.VERIFIED, ...listingFilter(settings) }).lean(),
//     User.findOne({ _id: guruji_id, role: ROLES.GURUJI, is_active: true }).select('_id').lean(),
//     GurujiPooja.findOne({ guruji_id, pooja_id: b.pooja_id, is_active: true }).lean(),
//   ]);
//   if (!profile || !gurujiUser || !offer) throw ApiError.badRequest('That Guruji cannot take this pooja');
//   if (await AvailabilityBlock.exists({ guruji_id, date: b.date, slot: { $in: [b.slot, BLOCK_SLOTS.FULL] } }))
//     throw ApiError.conflict('That Guruji has blocked this date');

//   // the new Guruji has not arrived yet: drop any OTP, he must mark arrival himself and a new random OTP is created then
//   let updated;
//   try {
//     updated = await Booking.findOneAndUpdate(
//       { _id: b._id, status: S.CONFIRMED, guruji_id: b.guruji_id },
//       {
//         $set: { guruji_id, needs_reassignment: false, arrived_at: null, start_attempts: 0, start_locked_until: null },
//         $unset: { start_otp: '', start_otp_salt: '', start_otp_hash: '' },
//         $push: {
//           reassignments: { from_guruji_id: b.guruji_id, to_guruji_id: guruji_id, by: adminId, reason: reason || '', at: new Date() },
//         },
//       },
//       { new: true }
//     );
//   } catch (err) {
//     if (err.code === 11000) throw ApiError.conflict('That Guruji already has a booking in this slot');
//     throw err;
//   }
//   if (!updated) throw ApiError.conflict('Booking was just updated. Please refresh');

//   await Promise.all([
//     notify(b.guruji_id, { title: 'Booking reassigned', body: `Your booking on ${b.date} was reassigned`, data: { booking_id: String(b._id) } }),
//     notify(guruji_id, { title: 'New booking', body: `A booking on ${b.date} was assigned to you`, data: { booking_id: String(b._id) } }),
//     notify(b.user_id, { title: 'Guruji changed', body: 'Your pooja has been assigned to another Guruji', data: { booking_id: String(b._id) } }),
//   ]);
//   return { id: updated._id, guruji_id: updated.guruji_id, status: updated.status };
// }

// export { SLOT_HOLDING_STATUSES };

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
  PAYMENT_METHOD,
} from '../config/constants.js';
import { addDays, slotStartAt, todayIST } from '../utils/date.js';
import { getPagination, paged } from '../utils/pagination.js';
import { getSettings, listingFilter } from './settings.service.js';
import * as payments from './payment.service.js';
import { notify } from './notification.service.js';
import { sendBookingOtpSms } from './sms.service.js';
import { handleSubscriptionWebhook } from './subscription.service.js';
import * as storage from './storage.service.js';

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

const acceptDeadline = () => new Date(Date.now() + BOOKING_LIMITS.ACCEPT_WINDOW_MINUTES * 60 * 1000);

// Start OTP: always a fresh random 4-digit code, generated only when the Guruji confirms he has arrived (see markArrival)
const newOtp = () => {
  const otp = String(crypto.randomInt(1000, 10000));
  const salt = crypto.randomBytes(8).toString('hex');
  return { otp, salt, hash: crypto.createHash('sha256').update(salt + otp).digest('hex') };
};

const sameOtp = (given, expected) => {
  const a = Buffer.from(String(given ?? '').trim());
  const b = Buffer.from(String(expected ?? '').trim());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const isParticipant = (b, userId) => [String(b.user_id), String(b.guruji_id)].includes(String(userId));

// ---- start-OTP lockout: 5 wrong tries -> locked for START_OTP_LOCK_MINUTES -> attempts reset automatically ----
// false (default): the OTP the family already sees keeps working after the cooldown, only the attempts are reset.
// true: a NEW random OTP is issued when the lock ends (the family must refresh their screen to see it, so the old one stops working).
const NEW_OTP_AFTER_LOCK = false;

function startLockedError(until) {
  const secs = Math.max(1, Math.ceil((new Date(until).getTime() - Date.now()) / 1000));
  return new ApiError(429, `Too many wrong OTP attempts. Try again in ${Math.ceil(secs / 60)} minute(s)`, {
    retry_after_seconds: secs,
    locked_until: until,
  });
}

/**
 * Runs BEFORE every OTP check. If the cooldown has ended, attempts go back to 0 and the lock is cleared
 * (the OTP itself is kept unless NEW_OTP_AFTER_LOCK is true). Atomic, so only one caller does it.
 * Also heals a booking stuck with attempts at the maximum but no lock time (left by the old permanent-lock code),
 * which would otherwise re-lock on the very next wrong try.
 */
async function unlockStartOtpIfDue(id) {
  const fresh = NEW_OTP_AFTER_LOCK ? newOtp() : null;
  const reset = await Booking.findOneAndUpdate(
    {
      _id: id,
      status: S.CONFIRMED,
      $or: [
        { start_locked_until: { $lte: new Date() } },
        { start_locked_until: null, start_attempts: { $gte: BOOKING_LIMITS.MAX_START_OTP_ATTEMPTS } },
      ],
    },
    {
      $set: {
        start_attempts: 0,
        start_locked_until: null,
        ...(fresh && { start_otp: fresh.otp, start_otp_salt: fresh.salt, start_otp_hash: fresh.hash }),
      },
    },
    { new: true }
  );
  if (reset && fresh) {
    await notify(reset.user_id, {
      title: 'New start OTP',
      body: `Start OTP: ${fresh.otp}. Tell it to the Guruji to begin the pooja`,
      data: { booking_id: String(reset._id), start_otp: fresh.otp },
    });
  }
  return reset;
}

/** Background / list helper: unlock every booking whose lock has ended (optionally only for one person). */
export async function resetExpiredStartLocks(filter = {}) {
  const rows = await Booking.find({ status: S.CONFIRMED, start_locked_until: { $lte: new Date() }, ...filter })
    .select('_id')
    .limit(100)
    .lean();
  for (const { _id } of rows) await unlockStartOtpIfDue(_id);
  return rows.length;
}

const reviewView = (r) => ({
  rating: r.rating,
  comment: r.comment ?? '',
  images: (r.images ?? []).map(storage.photoUrl),
  created_at: r.created_at,
});

const loadMine = async (id, userId, select = '') => {
  const q = Booking.findById(id);
  if (select) q.select(select);
  const b = await q;
  if (!b || !isParticipant(b, userId)) throw ApiError.notFound('Booking not found');
  return b;
};

// ---------------------------------------------------------------- create
export async function createBooking(user, body, group_id) {
  const { guruji_id, pooja_id, locality_id, date, slot, time, with_samagri, address, notes, pay_advance } = body;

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

  if (await AvailabilityBlock.exists({ guruji_id, date, slot: { $in: [slot, BLOCK_SLOTS.FULL] } }))
    throw ApiError.conflict('This Guruji is not available on the selected date and slot');

  // ---- price snapshot ----
  const dakshina = with_samagri ? offer.fee_with_samagri : offer.fee_without_samagri;

  // Normally the family chooses COD or ONLINE later, on verify-payment. The legacy flag pay_advance=false ("pay later") means COD up front.
  const method = pay_advance === false ? PAYMENT_METHOD.COD : PAYMENT_METHOD.ONLINE;
  const isCod = method === PAYMENT_METHOD.COD;

  // COD: nothing is charged online. The whole dakshina is paid to the Guruji after the pooja.
  const advance_token = isCod ? 0 : Math.min(settings.advance_token, dakshina);
  const convenience_fee = isCod ? 0 : settings.convenience_fee;
  const pay_online = advance_token + convenience_fee;

  let booking;
  try {
    booking = await Booking.create({
      user_id: user._id,
      group_id,
      guruji_id,
      pooja_id,
      locality_id,
      date,
      slot,
      time,
      with_samagri,
      address,
      notes,
      price_snapshot: { dakshina, advance_token, convenience_fee, pay_online, balance_due: dakshina - advance_token },
      payment: { method },
      status: S.PENDING_PAYMENT,
      slot_active: true,
      lock_expires_at: new Date(Date.now() + env.SLOT_LOCK_MINUTES * 60 * 1000),
    });
  } catch (err) {
    // The unique partial index decided: someone else holds this slot
    if (err.code === 11000) throw ApiError.conflict('Sorry, this slot was just booked by someone else');
    throw err;
  }

  // Cash on delivery chosen up front: no order, no checkout, the request goes straight to the Guruji
  if (isCod) {
    const confirmed = await confirmCod(booking);
    return { booking: await serializeDetail(confirmed, user), checkout: null };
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
/** Audit row + notifications once the online payment is received. The booking now waits for the Guruji. */
async function onPaid(booking, { payment_id, source }) {
  await payments.logPayment({
    booking_id: booking._id,
    user_id: booking.user_id,
    type: 'PAYMENT',
    provider: env.PAYMENT_MODE,
    order_id: booking.payment.order_id,
    payment_id,
    amount: booking.price_snapshot.pay_online,
    status: 'PAID',
    note: source,
  });
  await Promise.all([
    notify(booking.guruji_id, {
      title: 'New booking request',
      body: `New pooja request on ${booking.date}. Please accept within ${BOOKING_LIMITS.ACCEPT_WINDOW_MINUTES / 60} hours`,
      data: { booking_id: String(booking._id) },
    }),
    notify(booking.user_id, {
      title: 'Request sent to the Guruji',
      body: `Payment received. Waiting for the Guruji to confirm your booking on ${booking.date}`,
      data: { booking_id: String(booking._id) },
    }),
  ]);
}

/**
 * Turn a paid PENDING_PAYMENT booking into AWAITING_GURUJI (the Guruji still has to accept). Idempotent and safe against races:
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
    { $set: { ...paidFields, status: S.AWAITING_GURUJI, accept_expires_at: acceptDeadline(), lock_expires_at: null } },
    { new: true }
  );

  if (confirmed) {
    await onPaid(confirmed, { payment_id, source });
    return confirmed;
  }

  const current = await Booking.findById(booking._id);
  if ([S.AWAITING_GURUJI, S.CONFIRMED, S.STARTED, S.COMPLETED].includes(current.status)) return current; // duplicate callback

  // Money arrived but the lock had already been released. Try to take the slot back.
  if (current.status === S.EXPIRED) {
    try {
      const revived = await Booking.findOneAndUpdate(
        { _id: current._id, status: S.EXPIRED },
        { $set: { ...paidFields, status: S.AWAITING_GURUJI, slot_active: true, accept_expires_at: acceptDeadline(), lock_expires_at: null } },
        { new: true }
      );
      if (revived) {
        await onPaid(revived, { payment_id, source });
        return revived;
      }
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

// ---------------------------------------------------------------- cash on delivery ("pay later")
/**
 * The family chose to pay the Guruji in cash: NOTHING is charged online (no advance token, no convenience fee).
 * PENDING_PAYMENT -> AWAITING_GURUJI in one atomic step, the price snapshot is rewritten to "all of the dakshina is due to the Guruji".
 * Idempotent: a double tap returns the booking as it is. Used by verify-payment (payment_method COD) and by POST /bookings with the legacy pay_advance=false.
 */
export async function confirmCod(booking) {
  const dakshina = booking.price_snapshot.dakshina;
  const confirmed = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      user_id: booking.user_id,
      status: S.PENDING_PAYMENT,
      lock_expires_at: { $gt: new Date() }, // no money is at stake, so an expired hold is never revived
      'payment.status': P.CREATED,
    },
    {
      $set: {
        status: S.AWAITING_GURUJI,
        accept_expires_at: acceptDeadline(),
        lock_expires_at: null,
        'payment.method': PAYMENT_METHOD.COD,
        'payment.status': P.COD_PENDING,
        'price_snapshot.advance_token': 0,
        'price_snapshot.convenience_fee': 0,
        'price_snapshot.pay_online': 0,
        'price_snapshot.balance_due': dakshina,
      },
    },
    { new: true }
  );

  if (confirmed) {
    await onCodChosen(confirmed);
    return confirmed;
  }

  const current = await Booking.findById(booking._id);
  if (!current) throw ApiError.notFound('Booking not found');
  const sent = [S.AWAITING_GURUJI, S.CONFIRMED, S.STARTED, S.COMPLETED].includes(current.status);
  if (sent && current.payment?.method === PAYMENT_METHOD.COD) return current; // duplicate tap
  if (sent) throw ApiError.conflict('This booking is already paid online');
  if (current.status === S.EXPIRED || current.status === S.PENDING_PAYMENT)
    throw ApiError.conflict('The slot hold has expired. Please book again');
  throw ApiError.conflict(`Booking is ${current.status}, the payment method cannot be chosen`);
}

async function onCodChosen(booking) {
  // The gateway order created at booking time will never be used
  await Payment.updateMany(
    { booking_id: booking._id, type: 'ORDER', status: 'CREATED' },
    { $set: { status: 'CANCELLED', note: 'family chose cash on delivery' } }
  );
  await payments.logPayment({
    booking_id: booking._id,
    user_id: booking.user_id,
    type: 'PAYMENT',
    provider: 'cod',
    order_id: booking.payment.order_id,
    amount: booking.price_snapshot.dakshina, // rupees the Guruji has to collect
    status: 'COD_PENDING',
    note: 'cash on delivery: nothing charged online',
  });
  await Promise.all([
    notify(booking.guruji_id, {
      title: 'New booking request (cash payment)',
      body: `New pooja request on ${booking.date}. The family will pay ₹${booking.price_snapshot.dakshina} to you directly. Please accept within ${BOOKING_LIMITS.ACCEPT_WINDOW_MINUTES / 60} hours`,
      data: { booking_id: String(booking._id) },
    }),
    notify(booking.user_id, {
      title: 'Request sent to the Guruji',
      body: `Nothing was charged. Pay ₹${booking.price_snapshot.dakshina} to the Guruji after the pooja on ${booking.date}. Waiting for the Guruji to confirm`,
      data: { booking_id: String(booking._id) },
    }),
  ]);
}

/**
 * Money was captured online for a booking that is already cash-on-delivery (double device, slow network, webhook after the
 * user switched to COD). Nobody should be charged twice for one pooja, so give it straight back. Idempotent per payment id.
 */
async function refundStrayCapture(booking, { payment_id, order_id, amount }) {
  if (await Payment.exists({ type: 'REFUND', payment_id, status: 'REFUNDED' })) return true;
  const r = await payments.refund({
    booking: { _id: booking._id, user_id: booking.user_id, payment: { order_id, payment_id } },
    amount,
    note: 'paid online after cash on delivery was chosen',
  });
  return r.ok;
}

export async function verifyPayment(user, id, body) {
  const booking = await Booking.findOne({ _id: id, user_id: user._id });
  if (!booking) throw ApiError.notFound('Booking not found');

  // Choice 1: cash on delivery. No gateway involved.
  if (body.payment_method === PAYMENT_METHOD.COD) {
    const confirmed = await confirmCod(booking);
    return serializeDetail(confirmed, user);
  }

  // Choice 2: online. The Razorpay signature proves the money was paid.
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
  if (booking.payment.order_id !== razorpay_order_id) throw ApiError.badRequest('Order does not belong to this booking');

  const ok = payments.verifyCheckoutSignature({
    order_id: razorpay_order_id,
    payment_id: razorpay_payment_id,
    signature: razorpay_signature,
  });
  if (!ok) throw ApiError.badRequest('Payment signature verification failed');

  if (booking.payment.method === PAYMENT_METHOD.COD) {
    // genuine online payment, but this booking was already switched to cash: refund it instead of keeping it
    const order = await Payment.findOne({ booking_id: booking._id, type: 'ORDER', order_id: razorpay_order_id }).lean();
    if (order) await refundStrayCapture(booking, { payment_id: razorpay_payment_id, order_id: razorpay_order_id, amount: order.amount });
    throw ApiError.conflict('This booking is set to cash on delivery. Your online payment will be refunded');
  }

  const confirmed = await markPaid(booking, { payment_id: razorpay_payment_id, source: 'app' });
  return serializeDetail(confirmed, user);
}

/** Razorpay webhook: backup in case the app closes before calling verify-payment */
export async function handleRazorpayWebhook({ rawBody, signature, event }) {
  if (!payments.verifyWebhookSignature(rawBody, signature)) throw ApiError.unauthorized('Invalid webhook signature');

  if (!['payment.captured', 'order.paid'].includes(event?.event)) return { handled: false };
  const entity = event.payload?.payment?.entity;
  if (!entity?.order_id) return { handled: false };

  const booking = await Booking.findOne({ 'payment.order_id': entity.order_id });
  if (!booking) return { handled: await handleSubscriptionWebhook(entity) }; // not a booking: maybe a Guruji plan purchase
  if (booking.payment.method === PAYMENT_METHOD.COD) {
    // the family switched to cash on delivery, but a capture for the old order still arrived: give it back
    const refunded = await refundStrayCapture(booking, { payment_id: entity.id, order_id: entity.order_id, amount: entity.amount / 100 });
    return { handled: refunded };
  }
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
const personBrief = (u) => (u ? { id: u._id, full_name: u.full_name ?? null, full_name_mr: u.full_name_mr ?? null } : null);

function listItem(b, viewerIsGuruji) {
  const other = viewerIsGuruji ? b.user_id : b.guruji_id;
  return {
    id: b._id,
    group_id: b.group_id,
    status: b.status,
    date: b.date,
    slot: b.slot,
    time: b.time,
    with_samagri: b.with_samagri,
    pooja: b.pooja_id && { id: b.pooja_id._id, name: b.pooja_id.name },
    locality: b.locality_id && { id: b.locality_id._id, name: b.locality_id.name },
    counterparty: personBrief(other),
    price_snapshot: b.price_snapshot,
    payment_method: b.payment?.method || PAYMENT_METHOD.ONLINE,
    needs_reassignment: b.needs_reassignment || undefined,
    guruji_arrived: b.status === S.CONFIRMED ? !!b.arrived_at : undefined,
    // family only: shown from the moment the Guruji taps "arrived: yes" until he starts the pooja with it
    start_otp: !viewerIsGuruji && b.status === S.CONFIRMED && b.arrived_at ? b.start_otp : undefined,
    created_at: b.createdAt,
  };
}

export async function listMyBookings(user, query) {
  const pg = getPagination(query);
  const isGuruji = user.role === ROLES.GURUJI;
  await resetExpiredStartLocks(isGuruji ? { guruji_id: user._id } : { user_id: user._id });
  const filter = isGuruji ? { guruji_id: user._id, status: { $nin: [S.PENDING_PAYMENT, S.EXPIRED] } } : { user_id: user._id };
  filter.auto_cancelled = { $ne: true }; // hide requests withdrawn because another Guruji accepted
  if (query.status) {
    filter.status = isGuruji ? { $in: [query.status], $nin: [S.PENDING_PAYMENT, S.EXPIRED] } : query.status;
  }
  const [rows, total] = await Promise.all([
    Booking.find(filter)
      .select('+start_otp')
      .sort({ createdAt: -1, _id: -1 })
      .skip(pg.skip)
      .limit(pg.limit)
      .populate('pooja_id', 'name')
      .populate('locality_id', 'name')
      .populate('user_id', 'full_name full_name_mr')
      .populate('guruji_id', 'full_name full_name_mr')
      .lean(),
    Booking.countDocuments(filter),
  ]);
  return paged(rows.map((b) => listItem(b, isGuruji)), total, pg);
}

/** Booking detail with privacy rules applied for whoever is looking */
export async function serializeDetail(booking, viewer) {
  await unlockStartOtpIfDue(booking._id);
  const b = await Booking.findById(booking._id)
    .select('+start_otp +start_otp_salt +start_otp_hash')
    .populate('pooja_id', 'name samagri_items')
    .populate('locality_id', 'name pincode')
    .populate('user_id', 'full_name full_name_mr phone')
    .populate('guruji_id', 'full_name full_name_mr phone')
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
    time: b.time,
    with_samagri: b.with_samagri,
    notes: b.notes,
    pooja: { id: b.pooja_id._id, name: b.pooja_id.name, samagri_items: b.with_samagri ? undefined : b.pooja_id.samagri_items },
    locality: { id: b.locality_id._id, name: b.locality_id.name },
    counterparty: {
      id: other._id,
      full_name: other.full_name ?? null,
      full_name_mr: other.full_name_mr ?? null,
      // phone: active ? other.phone : undefined, // phone only while the booking is live
      phone: active || (viewerIsGuruji && b.status === S.COMPLETED) ? other.phone : undefined,
    },
    price_snapshot: b.price_snapshot,
    payment: {
      method: b.payment.method || PAYMENT_METHOD.ONLINE,
      status: b.payment.status,
      refunded_amount: b.payment.refunded_amount || 0,
      refund_failed: b.payment.refund_failed || undefined,
    },
    lock_expires_at: b.status === S.PENDING_PAYMENT ? b.lock_expires_at : undefined,
    accept_expires_at: b.status === S.AWAITING_GURUJI ? b.accept_expires_at : undefined,
    confirmed_at: b.confirmed_at,
    arrived_at: b.arrived_at || undefined,
    started_at: b.started_at,
    completed_at: b.completed_at,
    cancelled_at: b.cancelled_at,
    cancel_reason: b.cancel_reason,
    needs_reassignment: b.needs_reassignment || undefined,
    review: b.review?.rating ? reviewView(b.review) : undefined,
    created_at: b.createdAt,
  };

  // Address is shared with the Guruji only after payment
  if (!viewerIsGuruji || confirmedOrLater) out.address = b.address;

  if (b.status === S.CONFIRMED) {
    const arrived = !!b.arrived_at;
    out.guruji_arrived = arrived;
    if (arrived) {
      const locked = b.start_locked_until && new Date(b.start_locked_until) > new Date();
      out.start_locked_until = locked ? b.start_locked_until : undefined; // Guruji is locked out until then
      out.start_attempts_left = locked ? 0 : Math.max(BOOKING_LIMITS.MAX_START_OTP_ATTEMPTS - (b.start_attempts || 0), 0);
    }
    if (viewerIsGuruji) {
      // Step 1: "Have you arrived at the location?" -> POST /bookings/:id/arrived { arrived: true }.
      // Step 2: once arrived, he types what the family tells him into POST /bookings/:id/start.
      // The Guruji gets NOTHING that could reveal the OTP (a salt+hash of a 4-digit code can be cracked in a millisecond).
      out.arrival_confirmation_required = !arrived;
      out.start_otp_required = arrived;
    } else if (arrived) {
      // Family: the OTP appears only after the Guruji said he arrived, and stays until he starts the pooja with it
      out.start_otp = b.start_otp;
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

// ---------------------------------------------------------------- cancel
export async function cancelBooking(user, id, reason) {
  const b = await loadMine(id, user._id);
  const byGuruji = String(b.guruji_id) === String(user._id);

  const allowed = byGuruji ? [S.CONFIRMED] : [S.PENDING_PAYMENT, S.AWAITING_GURUJI, S.CONFIRMED]; // Guruji answers a waiting request via PATCH /:id/status
  if (!allowed.includes(b.status)) throw ApiError.conflict(`A booking that is ${b.status} cannot be cancelled`);

  const wasPaid = b.status !== S.PENDING_PAYMENT;
  const notAccepted = b.status === S.AWAITING_GURUJI; // Guruji never confirmed: nobody is at fault, refund everything
  const { advance_token, pay_online } = b.price_snapshot;
  const hoursLeft = (slotStartAt(b.date, b.slot).getTime() - Date.now()) / 3600000;

  let refundAmount = 0;
  let compensation = 0;
  if (wasPaid) {
    if (byGuruji || notAccepted) refundAmount = pay_online; // Guruji cancels / declines, or family withdraws before acceptance: everything back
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
        needs_reassignment: byGuruji && !notAccepted,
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
      note: byGuruji ? 'cancelled by Guruji' : notAccepted ? 'cancelled by user before Guruji accepted' : 'cancelled by user (>=24h)',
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
  } else if (!wasPaid || b.payment?.method === PAYMENT_METHOD.COD) {
    // nothing was ever collected online (unpaid lock, or cash on delivery): the payment is void
    await Booking.updateOne({ _id: cancelled._id }, { $set: { 'payment.status': P.FAILED } });
  }
  await Booking.updateOne({ _id: cancelled._id }, { $set: { accept_expires_at: null } });

  await notify(byGuruji ? b.user_id : b.guruji_id, {
    title: 'Booking cancelled',
    body: `The booking on ${b.date} was cancelled`,
    data: { booking_id: String(b._id) },
  });
  return serializeDetail(cancelled, user);
}

// ---------------------------------------------------------------- Guruji accepts / declines
/** The Guruji accepts a paid request: the booking becomes CONFIRMED. No OTP yet, it is created when he marks "arrived" (markArrival). */
export async function acceptBooking(user, id) {
  const request = await Booking.findOne({ _id: id, guruji_id: user._id }).select('group_id').lean();
  let accepted;
  try {
    accepted = await Booking.findOneAndUpdate(
      { _id: id, guruji_id: user._id, status: S.AWAITING_GURUJI, accept_expires_at: { $gt: new Date() } },
      { $set: { status: S.CONFIRMED, confirmed_at: new Date(), accepted_at: new Date(), accept_expires_at: null, ...(request?.group_id && { group_won: true }) } },
      { new: true }
    );
  } catch (err) {
    // the unique index on group_id lets only one Guruji of a group win
    if (err.code === 11000) throw ApiError.conflict('Another Guruji has already accepted this request');
    throw err;
  }

  if (!accepted) {
    const b = await Booking.findOne({ _id: id, guruji_id: user._id }).select('status').lean();
    if (!b || [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status)) throw ApiError.notFound('Booking not found');
    if (b.status === S.AWAITING_GURUJI) {
      await expireUnaccepted(); // deadline passed but the job has not run yet: cancel + refund now
      throw ApiError.conflict('The time to accept this booking has passed. The family has been refunded');
    }
    throw ApiError.conflict(`Booking is ${b.status}, it cannot be accepted`);
  }

  if (accepted.group_id) await cancelSiblings(accepted);

  await notify(accepted.user_id, {
    title: 'Guruji confirmed your booking',
    body: `Your booking on ${accepted.date} is confirmed. You will get the start OTP when the Guruji reaches your location`,
    data: { booking_id: String(accepted._id) },
  });
  return serializeDetail(accepted, user);
}

/**
 * "Have you arrived at the location?" (Guruji, booking must be CONFIRMED).
 *  - arrived: true  -> a fresh random OTP is created NOW, saved, and becomes visible to the family (detail + list + SMS + push).
 *                      It stays visible until the Guruji enters it in POST /:id/start. Calling again keeps the same OTP.
 *  - arrived: false -> nothing happens, no OTP exists and the family sees nothing.
 */
export async function markArrival(user, id, { arrived }) {
  const b = await Booking.findOne({ _id: id, guruji_id: user._id }).select('status arrived_at').lean();
  if (!b || [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status)) throw ApiError.notFound('Booking not found');
  if (b.status !== S.CONFIRMED) throw ApiError.conflict(`Booking is ${b.status}, arrival cannot be marked`);

  if (!arrived || b.arrived_at) return serializeDetail(b, user); // "No", or "Yes" tapped twice: OTP unchanged

  const otp = newOtp();
  const updated = await Booking.findOneAndUpdate(
    { _id: id, guruji_id: user._id, status: S.CONFIRMED, arrived_at: null },
    { $set: { arrived_at: new Date(), start_otp: otp.otp, start_otp_salt: otp.salt, start_otp_hash: otp.hash, start_attempts: 0, start_locked_until: null } },
    { new: true }
  );
  if (!updated) return serializeDetail(await Booking.findById(id), user); // lost a race with a double tap or a cancel

  const customer = await User.findById(updated.user_id).select('phone').lean();
  const sms = customer?.phone ? await sendBookingOtpSms(customer.phone, otp.otp) : 'skipped';
  await notify(updated.user_id, {
    title: 'Your Guruji has arrived',
    body: `Start OTP: ${otp.otp}. Tell it to the Guruji to begin the pooja`,
    data: { booking_id: String(updated._id), start_otp: otp.otp },
  });
  return { ...(await serializeDetail(updated, user)), customer_otp_sms: sms };
}

/**
 * Customer polls this (GET /bookings/:id/otp): { guruji_arrived, start_otp }.
 * start_otp is null until the Guruji taps "arrived: yes"; then the same OTP every call until the pooja starts.
 */
export async function getStartOtp(user, id) {
  await unlockStartOtpIfDue(id);
  const b = await Booking.findOne({ _id: id, user_id: user._id }).select('+start_otp').lean();
  if (!b) throw ApiError.notFound('Booking not found');
  const show = b.status === S.CONFIRMED && !!b.arrived_at && !!b.start_otp;
  const locked = b.start_locked_until && new Date(b.start_locked_until) > new Date();
  return {
    booking_id: b._id,
    status: b.status,
    guruji_arrived: !!b.arrived_at,
    start_otp: show ? b.start_otp : null,
    start_locked_until: locked ? b.start_locked_until : null,
  };
}

/**
 * GET /bookings/:id/arrived  -  "has the Guruji arrived?" for either side.
 * Customer: { guruji_arrived, arrived_at, start_otp }  (start_otp only from "arrived: yes" until the pooja starts)
 * Guruji:   { guruji_arrived, arrived_at, arrival_confirmation_required, start_otp_required }  (never the OTP)
 */
export async function getArrival(user, id) {
  await unlockStartOtpIfDue(id);
  const b = await Booking.findById(id).select('+start_otp').lean();
  if (!b || !isParticipant(b, user._id)) throw ApiError.notFound('Booking not found');
  const isGuruji = String(b.guruji_id) === String(user._id);
  if (isGuruji && [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status)) throw ApiError.notFound('Booking not found');

  const arrived = !!b.arrived_at;
  const live = b.status === S.CONFIRMED;
  const out = { booking_id: b._id, status: b.status, guruji_arrived: arrived, arrived_at: b.arrived_at || null };
  if (isGuruji) {
    out.arrival_confirmation_required = live && !arrived; // show the "Have you arrived? Yes / No" prompt
    out.start_otp_required = live && arrived; // show the "Enter OTP" screen
  } else {
    out.start_otp = live && arrived && b.start_otp ? b.start_otp : null;
  }
  return out;
}

/** Full refund of the online payment for a request that never became CONFIRMED. Never throws. */
async function refundUnaccepted(booking, note) {
  const amount = booking.price_snapshot.pay_online;
  if (amount <= 0) {
    // cash on delivery: there is nothing to give back, just close the payment
    if (booking.payment?.method === PAYMENT_METHOD.COD)
      await Booking.updateOne({ _id: booking._id }, { $set: { 'payment.status': P.FAILED } });
    return;
  }
  const r = await payments.refund({ booking, amount, note });
  await Booking.updateOne(
    { _id: booking._id },
    {
      $set: {
        'payment.status': r.ok ? P.REFUNDED : P.PAID,
        'payment.refunded_amount': r.amount,
        'payment.refund_id': r.refund_id,
        'payment.refund_failed': !r.ok,
      },
    }
  );
}

/** The Guruji denies a request that is still waiting: status DENIED, slot freed, family refunded in full. */
export async function denyBooking(user, id, reason) {
  const denied = await Booking.findOneAndUpdate(
    { _id: id, guruji_id: user._id, status: S.AWAITING_GURUJI },
    {
      $set: {
        status: S.DENIED,
        slot_active: false,
        cancelled_at: new Date(),
        cancelled_by: user._id,
        cancel_reason: reason || 'Denied by Guruji',
        accept_expires_at: null,
      },
    },
    { new: true }
  );
  if (!denied) {
    const b = await Booking.findOne({ _id: id, guruji_id: user._id }).select('status').lean();
    if (!b || [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status)) throw ApiError.notFound('Booking not found');
    throw ApiError.conflict(`Booking is ${b.status}, it cannot be denied`);
  }
  await refundUnaccepted(denied, 'denied by Guruji');
  await notify(denied.user_id, {
    title: 'Booking denied',
    body: `The Guruji could not take your booking on ${denied.date}. Your payment is being refunded. Please book another Guruji`,
    data: { booking_id: String(denied._id) },
  });
  return serializeDetail(denied, user);
}

/** Single entry point for the Guruji's answer: status CONFIRMED (accept) or DENIED */
export const respondToBooking = (user, id, { status, reason }) =>
  status === S.CONFIRMED ? acceptBooking(user, id) : denyBooking(user, id, reason);

/** Paid requests the Guruji ignored past the deadline: cancel, free the slot, refund everything. Idempotent. */
export async function expireUnaccepted() {
  const due = await Booking.find({ status: S.AWAITING_GURUJI, accept_expires_at: { $lt: new Date() } }).select('_id').lean();
  let n = 0;
  for (const { _id } of due) {
    const b = await Booking.findOneAndUpdate(
      { _id, status: S.AWAITING_GURUJI, accept_expires_at: { $lt: new Date() } },
      { $set: { status: S.NOT_ACCEPTED, slot_active: false, cancelled_at: new Date(), cancel_reason: 'Guruji did not respond in time', accept_expires_at: null } },
      { new: true }
    );
    if (!b) continue; // accepted or cancelled in the meantime
    n += 1;
    await refundUnaccepted(b, 'Guruji did not accept in time');
    await Promise.all([
      notify(b.user_id, { title: 'Booking not confirmed', body: `The Guruji did not confirm in time. Your payment is being refunded. Please book another Guruji`, data: { booking_id: String(_id) } }),
      notify(b.guruji_id, { title: 'Booking expired', body: `You did not accept the request for ${b.date} in time, so it was cancelled`, data: { booking_id: String(_id) } }),
    ]);
  }
  return n;
}

// ---------------------------------------------------------------- start / complete / review
export async function startBooking(user, id, { otp, started_at }) {
  await unlockStartOtpIfDue(id); // cooldown over? attempts are reset BEFORE the OTP is checked
  const b = await Booking.findOne({ _id: id, guruji_id: user._id }).select('+start_otp');
  if (!b) throw ApiError.notFound('Booking not found');
  if (b.status !== S.CONFIRMED) throw ApiError.conflict(`Booking is ${b.status}, it cannot be started`);
  if (!b.arrived_at || !b.start_otp) throw ApiError.conflict('Confirm that you have arrived at the location first');
  if (b.start_locked_until && b.start_locked_until > new Date()) throw startLockedError(b.start_locked_until);

  if (!sameOtp(otp, b.start_otp)) {
    const max = BOOKING_LIMITS.MAX_START_OTP_ATTEMPTS;
    const lockUntil = new Date(Date.now() + BOOKING_LIMITS.START_OTP_LOCK_MINUTES * 60 * 1000);
    // one atomic step: count the wrong try and, if it was the last allowed one, start the lock
    const upd = await Booking.findOneAndUpdate(
      { _id: b._id, status: S.CONFIRMED },
      [
        { $set: { start_attempts: { $add: [{ $ifNull: ['$start_attempts', 0] }, 1] } } },
        { $set: { start_locked_until: { $cond: [{ $gte: ['$start_attempts', max] }, lockUntil, '$start_locked_until'] } } },
      ],
      { new: true }
    );
    if (upd?.start_locked_until && upd.start_attempts >= max) throw startLockedError(upd.start_locked_until);
    throw ApiError.badRequest(`Incorrect OTP. ${Math.max(max - (upd?.start_attempts ?? 0), 0)} attempt(s) left`);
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

export async function reviewBooking(user, id, { rating, comment }, files = []) {
  const images = [];
  let reviewed;
  try {
    for (const file of files) images.push(await storage.savePhoto(file));

    reviewed = await Booking.findOneAndUpdate(
      { _id: id, user_id: user._id, status: S.COMPLETED, 'review.rating': { $exists: false } },
      { $set: { review: { rating, comment: comment || '', images, created_at: new Date() } } },
      { new: true }
    );
    if (!reviewed) {
      const b = await Booking.findOne({ _id: id, user_id: user._id }).select('status review').lean();
      if (!b) throw ApiError.notFound('Booking not found');
      if (b.review?.rating) throw ApiError.conflict('You have already reviewed this booking');
      throw ApiError.conflict('You can review only after the pooja is completed');
    }
  } catch (err) {
    await Promise.all(images.map(storage.removePhoto)); // don't leave unused files behind
    throw err;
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

/** GET /bookings/:id/review  -  the review of one booking, for the customer or the Guruji */
export async function getBookingReview(user, id) {
  const b = await Booking.findById(id).select('user_id guruji_id status review').lean();
  if (!b || !isParticipant(b, user._id)) throw ApiError.notFound('Booking not found');
  const isGuruji = String(b.guruji_id) === String(user._id);
  if (isGuruji && [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status)) throw ApiError.notFound('Booking not found');

  const review = b.review?.rating ? reviewView(b.review) : null;
  return {
    booking_id: b._id,
    status: b.status,
    reviewed: !!review,
    can_review: !isGuruji && b.status === S.COMPLETED && !review,
    review,
  };
}

// ---------------------------------------------------------------- admin
export async function reassignBooking(adminId, id, { guruji_id, reason }) {
  const b = await Booking.findById(id);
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

  // the new Guruji has not arrived yet: drop any OTP, he must mark arrival himself and a new random OTP is created then
  let updated;
  try {
    updated = await Booking.findOneAndUpdate(
      { _id: b._id, status: S.CONFIRMED, guruji_id: b.guruji_id },
      {
        $set: { guruji_id, needs_reassignment: false, arrived_at: null, start_attempts: 0, start_locked_until: null },
        $unset: { start_otp: '', start_otp_salt: '', start_otp_hash: '' },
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

// ---------------------------------------------------------------- request 3 Gurujis, first to accept wins
export async function createBookingBatch(user, { items }) {
  const [first] = items;
  if (items.length < 2 || items.length > 3) throw ApiError.badRequest('Select 2 or 3 Gurujis');
  if (items.some((i) => i.pooja_id !== first.pooja_id || i.date !== first.date || i.slot !== first.slot))
    throw ApiError.badRequest('All requests must be for the same pooja, date and slot');
  if (new Set(items.map((i) => i.guruji_id)).size !== items.length) throw ApiError.badRequest('Select different Gurujis');

  const group_id = crypto.randomUUID();
  const results = [];
  try {
    for (const item of items) results.push(await createBooking(user, item, group_id));
  } catch (err) {
    // all or nothing: withdraw the ones already created
    await Booking.updateMany(
      { group_id },
      { $set: { status: S.CANCELLED_BY_USER, slot_active: false, auto_cancelled: true, lock_expires_at: null, accept_expires_at: null, 'payment.status': P.FAILED } }
    );
    throw err;
  }
  return { group_id, bookings: results.map((r) => r.booking), checkouts: results.map((r) => r.checkout) };
}

/** One Guruji accepted: withdraw the other requests of the group and give back anything paid for them. */
async function cancelSiblings(winner) {
  const open = { group_id: winner.group_id, _id: { $ne: winner._id }, status: { $in: [S.PENDING_PAYMENT, S.AWAITING_GURUJI] } };
  for (const { _id } of await Booking.find(open).select('_id').lean()) {
    // returns the booking as it was BEFORE the update, so we know whether money was taken
    const old = await Booking.findOneAndUpdate(
      { ...open, _id },
      { $set: { status: S.CANCELLED_BY_USER, slot_active: false, auto_cancelled: true, cancelled_at: new Date(), cancel_reason: 'Another Guruji accepted', lock_expires_at: null, accept_expires_at: null } }
    );
    if (!old) continue;
    if (old.payment.status === P.PAID) await refundUnaccepted(old, 'another Guruji accepted');
    else await Booking.updateOne({ _id }, { $set: { 'payment.status': P.FAILED } });
    if (old.status === S.AWAITING_GURUJI)
      await notify(old.guruji_id, { title: 'Request withdrawn', body: `The request for ${old.date} is no longer available`, data: { booking_id: String(_id) } });
  }
}

export { SLOT_HOLDING_STATUSES };