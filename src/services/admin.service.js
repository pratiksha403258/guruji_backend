// import { User } from '../models/User.model.js';
// import { GurujiProfile } from '../models/GurujiProfile.model.js';
// import { GurujiPooja } from '../models/GurujiPooja.model.js';
// import { Booking } from '../models/Booking.model.js';
// import { Pooja } from '../models/Pooja.model.js';
// import { Locality } from '../models/Locality.model.js';
// import { ApiError } from '../utils/ApiError.js';
// import { KYC_STATUS, BOOKING_STATUS as S, PAYMENT_STATUS as P, ROLES } from '../config/constants.js';
// import { todayIST, addDays } from '../utils/date.js';
// import { Subscription } from '../models/Subscription.model.js';
// import { getPagination, paged } from '../utils/pagination.js';
// import { getSettings } from './settings.service.js';
// import { signKycUrl } from '../utils/signedUrl.js';
// import { notify } from './notification.service.js';
// import * as storage from './storage.service.js';
// import { commissionLookup } from './commission.service.js';
// import crypto from 'crypto';
// import { RefreshToken } from '../models/RefreshToken.model.js';

// const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

// export async function dashboard() {
//   const today = todayIST();
//   const [gurujis, pendingKyc, verified, users, todayBookings, byStatus, revenue] = await Promise.all([
//     User.countDocuments({ role: ROLES.GURUJI }),
//     GurujiProfile.countDocuments({ kyc_status: KYC_STATUS.PENDING, 'kyc.submitted_at': { $ne: null } }),
//     GurujiProfile.countDocuments({ kyc_status: KYC_STATUS.VERIFIED }),
//     User.countDocuments({ role: ROLES.USER }),
//     Booking.countDocuments({ date: today, status: { $in: [S.CONFIRMED, S.STARTED, S.COMPLETED] } }),
//     Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
//     Booking.aggregate([
//       { $match: { 'payment.status': { $in: [P.PAID, P.PARTIALLY_REFUNDED] } } },
//       { $group: { _id: null, convenience_fees: { $sum: '$price_snapshot.convenience_fee' }, tokens_held: { $sum: '$price_snapshot.advance_token' }, count: { $sum: 1 } } },
//     ]),
//   ]);
//   return {
//     gurujis: { total: gurujis, verified, pending_kyc: pendingKyc },
//     families: users,
//     bookings_today: todayBookings,
//     bookings_by_status: Object.fromEntries(byStatus.map((r) => [r._id, r.count])),
//     revenue: { platform_fees: revenue[0]?.convenience_fees ?? 0, paid_bookings: revenue[0]?.count ?? 0 },
//   };
// }

// // ---------------- enhanced dashboard ----------------
// const TZ = '+05:30';
// const PAID = [P.PAID, P.PARTIALLY_REFUNDED];
// const CANCELLED = [S.CANCELLED_BY_USER, S.CANCELLED_BY_GURUJI, S.DENIED, S.NOT_ACCEPTED];

// const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
// const percent = (part, total) => (total ? Math.round((part / total) * 1000) / 10 : 0);
// const sumIf = (cond, value = 1) => ({ $sum: { $cond: [cond, value, 0] } });
// const isPaid = { $in: ['$payment.status', PAID] };

// /** Total / active / inactive / new users of one role */
// async function userStats(role, range) {
//   const [total, inactive, added] = await Promise.all([
//     User.countDocuments({ role }),
//     User.countDocuments({ role, is_active: false }),
//     User.countDocuments({ role, createdAt: range }),
//   ]);
//   return { total, active: total - inactive, inactive, new_in_period: added };
// }

// /** Booking numbers for bookings CREATED in the range (unpaid expired holds are left out) */
// async function bookingStats(range) {
//   const [r] = await Booking.aggregate([
//     { $match: { createdAt: range, status: { $nin: [S.PENDING_PAYMENT, S.EXPIRED] } } },
//     {
//       $group: {
//         _id: null,
//         total: { $sum: 1 },
//         completed: sumIf({ $eq: ['$status', S.COMPLETED] }),
//         cancelled: sumIf({ $in: ['$status', CANCELLED] }),
//         completed_value: sumIf({ $eq: ['$status', S.COMPLETED] }, '$price_snapshot.dakshina'),
//         platform_fees: sumIf(isPaid, '$price_snapshot.convenience_fee'),
//         refunded: { $sum: '$payment.refunded_amount' },
//         cod: sumIf({ $eq: ['$payment.method', 'COD'] }),
//       },
//     },
//   ]);
//   const { total = 0, completed = 0, cancelled = 0, completed_value = 0, platform_fees = 0, refunded = 0, cod = 0 } = r ?? {};
//   return {
//     total,
//     completed,
//     cancelled,
//     completion_rate: percent(completed, total),
//     cancellation_rate: percent(cancelled, total),
//     completed_value,
//     platform_fees,
//     refunded,
//     cod,
//     online: total - cod,
//   };
// }

// /** Top 5 by number of completed bookings in the range */
// const top = (range, field, collection, nameField) =>
//   Booking.aggregate([
//     { $match: { createdAt: range, status: S.COMPLETED } },
//     { $group: { _id: `$${field}`, bookings: { $sum: 1 }, value: { $sum: '$price_snapshot.dakshina' } } },
//     { $sort: { bookings: -1, value: -1 } },
//     { $limit: 5 },
//     { $lookup: { from: collection, localField: '_id', foreignField: '_id', as: 'ref' } },
//     { $project: { _id: 0, id: '$_id', name: { $first: `$ref.${nameField}` }, bookings: 1, value: 1 } },
//   ]);

// /** GET /admin/dashboard?from=YYYY-MM-DD&to=YYYY-MM-DD  (default: last 30 days) */
// export async function enhancedDashboard(query = {}) {
//   const to = query.to || todayIST();
//   if (!isDate(to)) throw ApiError.badRequest('to must be YYYY-MM-DD');
//   const from = query.from || addDays(to, -29);
//   if (!isDate(from) || from > to) throw ApiError.badRequest('from must be YYYY-MM-DD and not after to');

//   const start = new Date(`${from}T00:00:00${TZ}`);
//   const end = new Date(`${to}T23:59:59.999${TZ}`);
//   const range = { $gte: start, $lte: end };

//   // previous period of the same length, for comparison
//   const length = end - start + 1;
//   const previousRange = { $gte: new Date(start - length), $lte: new Date(end - length) };

//   const now = new Date();
//   const nextWeek = new Date(now.getTime() + 7 * 86400000);

//   const [basic, families, gurujis, current, previous, trend, topGurujis, topPoojas, topLocalities, kyc, featured, ratings, subs, actions] =
//     await Promise.all([
//       dashboard(),
//       userStats(ROLES.USER, range),
//       userStats(ROLES.GURUJI, range),
//       bookingStats(range),
//       bookingStats(previousRange),
//       Booking.aggregate([
//         { $match: { createdAt: range, status: { $nin: [S.PENDING_PAYMENT, S.EXPIRED] } } },
//         {
//           $group: {
//             _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } },
//             bookings: { $sum: 1 },
//             platform_fees: sumIf(isPaid, '$price_snapshot.convenience_fee'),
//           },
//         },
//         { $sort: { _id: 1 } },
//       ]),
//       top(range, 'guruji_id', 'users', 'full_name'),
//       top(range, 'pooja_id', 'poojas', 'name'),
//       top(range, 'locality_id', 'localities', 'name'),
//       GurujiProfile.aggregate([{ $group: { _id: '$kyc_status', count: { $sum: 1 } } }]),
//       GurujiProfile.countDocuments({ is_featured: true }),
//       GurujiProfile.aggregate([{ $group: { _id: null, sum: { $sum: '$rating_sum' }, count: { $sum: '$rating_count' } } }]),
//       Subscription.aggregate([
//         { $match: { status: 'PAID', 'payment.paid_at': range } },
//         { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: '$plan.price' } } },
//       ]),
//       Promise.all([
//         GurujiProfile.countDocuments({ kyc_status: KYC_STATUS.PENDING, 'kyc.submitted_at': { $ne: null } }),
//         Booking.countDocuments({ needs_reassignment: true }),
//         Booking.countDocuments({ 'payment.refund_failed': true }),
//         Booking.countDocuments({ status: S.AWAITING_GURUJI }),
//         GurujiProfile.countDocuments({ subscription_expires_at: { $gte: now, $lte: nextWeek } }),
//         Booking.countDocuments({ 'review.rating': { $lte: 2 }, 'review.created_at': range }),
//       ]),
//     ]);

//   // fill days with no bookings so charts have no gaps (limited to one year)
//   const byDay = new Map(trend.map((t) => [t._id, t]));
//   const daily = [];
//   for (let d = from; d <= to && daily.length < 366; d = addDays(d, 1)) {
//     daily.push({ date: d, bookings: byDay.get(d)?.bookings ?? 0, platform_fees: byDay.get(d)?.platform_fees ?? 0 });
//   }

//   const change = (key) => (previous[key] ? percent(current[key] - previous[key], previous[key]) : null);
//   const [pendingKyc, reassign, refundFailed, awaiting, expiringSoon, lowReviews] = actions;

//   return {
//     ...basic, // existing fields are unchanged (all-time numbers)
//     period: { from, to },
//     users: { families, gurujis },
//     guruji_details: {
//       kyc: Object.fromEntries(kyc.map((k) => [k._id, k.count])),
//       featured,
//       average_rating: ratings[0]?.count ? Math.round((ratings[0].sum / ratings[0].count) * 100) / 100 : 0,
//       total_reviews: ratings[0]?.count ?? 0,
//     },
//     period_bookings: current,
//     change_percent: {
//       bookings: change('total'),
//       completed: change('completed'),
//       platform_fees: change('platform_fees'),
//     },
//     subscriptions: { sold: subs[0]?.count ?? 0, revenue: subs[0]?.amount ?? 0 },
//     daily_trend: daily,
//     top_gurujis: topGurujis,
//     top_poojas: topPoojas,
//     top_localities: topLocalities,
//     action_items: {
//       pending_kyc: pendingKyc,
//       needs_reassignment: reassign,
//       failed_refunds: refundFailed,
//       awaiting_guruji: awaiting,
//       subscriptions_expiring_7_days: expiringSoon,
//       low_rating_reviews: lowReviews,
//     },
//   };
// }

// /**
//  * ALL Gurujis (every user with role GURUJI), including the ones who only logged in and have not saved a
//  * profile or uploaded KYC yet. Optional filter: kyc_status = PENDING | VERIFIED | REJECTED.
//  * PENDING means "submitted documents and waiting for a decision" (the approval queue).
//  */
// export async function listGurujis({ kyc_status, q, ...rest }) {
//   const pg = getPagination(rest);
//   const match = { role: ROLES.GURUJI };
//   if (q) {
//     const safe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
//     match.$or = [{ phone: new RegExp(safe) }, { full_name: new RegExp(safe, 'i') }];
//   }

//   const pipeline = [
//     { $match: match },
//     { $lookup: { from: GurujiProfile.collection.name, localField: '_id', foreignField: 'user_id', as: 'profile' } },
//     { $addFields: { profile: { $arrayElemAt: ['$profile', 0] } } },
//     {
//       $addFields: {
//         eff_status: { $ifNull: ['$profile.kyc_status', { $ifNull: ['$kyc_status', KYC_STATUS.PENDING] }] },
//         submitted: { $ne: [{ $ifNull: ['$profile.kyc.submitted_at', null] }, null] },
//       },
//     },
//   ];
//   if (kyc_status === KYC_STATUS.PENDING) pipeline.push({ $match: { eff_status: KYC_STATUS.PENDING, submitted: true } });
//   else if (kyc_status) pipeline.push({ $match: { eff_status: kyc_status } });

//   pipeline.push(
//     { $sort: { 'profile.kyc.submitted_at': -1, createdAt: -1 } },
//     { $facet: { items: [{ $skip: pg.skip }, { $limit: pg.limit }], total: [{ $count: 'n' }] } }
//   );
//   const [out] = await User.aggregate(pipeline);
//   const total = out?.total?.[0]?.n ?? 0;

//   const commissionOf = await commissionLookup();

//   return paged(
//     (out?.items ?? []).map((u) => ({
//       id: u._id,
//       full_name: u.full_name ?? null,
//       phone: u.phone,
//       is_active: u.is_active,
//       kyc_status: u.eff_status,
//       profile_saved: !!u.profile?.profile_saved_at,
//       kyc_submitted: u.submitted,
//       kyc_documents_count: kycDocuments(u.profile?.kyc).length,
//       documents: kycDocuments(u.profile?.kyc), // so the approval queue can show the files without opening each profile
//       experience_years: u.profile?.experience_years ?? null,
//       photo_url: storage.photoUrl(u.profile?.photo),
//       submitted_at: u.profile?.kyc?.submitted_at ?? null,
//       commission: commissionOf(u.commission_id),
//       registered_at: u.createdAt,
//     })),
//     total,
//     pg
//   );
// }

// /**
//  * Every KYC file the Guruji uploaded, ready for the admin screen: type, label, file type and a short-lived signed link
//  * (the files themselves are never public). Empty array = nothing uploaded yet.
//  */
// function kycDocuments(kyc) {
//   const docs = [];
//   const add = (type, label, file) => {
//     if (!file) return;
//     const ext = String(file).split('.').pop().toLowerCase();
//     docs.push({ type, label, file_type: ext, is_pdf: ext === 'pdf', url: signKycUrl(file) });
//   };
//   add('AADHAAR', 'Aadhaar card', kyc?.aadhaar_file);
//   (kyc?.certificate_files ?? []).forEach((f, i) => add('CERTIFICATE', `Certificate ${i + 1}`, f));
//   return docs;
// }

// export async function getGuruji(id) {
//   const [user, profile, offers] = await Promise.all([
//     User.findOne({ _id: id, role: ROLES.GURUJI }).select('full_name phone is_active createdAt kyc_status').lean(),
//     GurujiProfile.findOne({ user_id: id }).populate('service_locality_ids', 'name').lean(),
//     GurujiPooja.find({ guruji_id: id }).populate('pooja_id', 'name').lean(),
//   ]);
//   if (!user) throw ApiError.notFound('Guruji not found');
//   const kyc = profile?.kyc ?? {};
//   return {
//     id: user._id,
//     full_name: user.full_name ?? null,
//     phone: user.phone,
//     is_active: user.is_active,
//     registered_at: user.createdAt,
//     profile_saved: !!profile?.profile_saved_at,
//     photo_url: storage.photoUrl(profile?.photo),
//     bio: profile?.bio ?? null,
//     experience_years: profile?.experience_years ?? null,
//     pathshala_name: profile?.pathshala_name ?? null,
//     education: profile?.education ?? [],
//     languages: profile?.languages ?? [],
//     specializations: profile?.specializations ?? [],
//     service_areas: profile?.service_locality_ids ?? [],
//     kyc: {
//       status: profile?.kyc_status ?? user.kyc_status ?? KYC_STATUS.PENDING,
//       rejection_reason: kyc.rejection_reason ?? null,
//       submitted_at: kyc.submitted_at ?? null,
//       verified_at: kyc.verified_at ?? null,
//       // short-lived signed links: the files themselves are never public
//       aadhaar_url: signKycUrl(kyc.aadhaar_file),
//       certificate_urls: (kyc.certificate_files ?? []).map((f) => signKycUrl(f)),
//       documents: kycDocuments(kyc), // same files as one list: type, label, file_type, url
//     },
//     poojas: offers.filter((o) => o.pooja_id).map((o) => ({
//       pooja_id: o.pooja_id._id,
//       name: o.pooja_id.name,
//       fee_without_samagri: o.fee_without_samagri,
//       fee_with_samagri: o.fee_with_samagri,
//       is_active: o.is_active,
//     })),
//     stats: {
//       rating_avg: profile?.rating_avg ?? 0,
//       rating_count: profile?.rating_count ?? 0,
//       total_poojas_completed: profile?.total_poojas_completed ?? 0,
//     },
//   };
// }

// export async function decideKyc(adminId, id, { status, reason }) {
//   const profile = await GurujiProfile.findOne({ user_id: id });
//   if (!profile) throw ApiError.notFound('Guruji not found');
//   if (!profile.kyc.aadhaar_file) throw ApiError.badRequest('Guruji has not uploaded KYC documents');
//   if (status === KYC_STATUS.VERIFIED && !profile.profile_saved_at)
//     throw ApiError.badRequest('Guruji has not completed the profile yet');

//   const settings = await getSettings();
//   const set = { kyc_status: status, 'kyc.verified_by': adminId };
//   if (status === KYC_STATUS.VERIFIED) {
//     set['kyc.verified_at'] = new Date();
//     set['kyc.rejection_reason'] = null;
//     // free trial starts the first time the Guruji is approved
//     if (!profile.trial_ends_at) set.trial_ends_at = new Date(Date.now() + settings.free_trial_days * 86400000);
//   } else {
//     set['kyc.rejection_reason'] = reason;
//     set['kyc.verified_at'] = null;
//   }

//   await GurujiProfile.updateOne({ _id: profile._id }, { $set: set });
//   await User.updateOne({ _id: id }, { $set: { kyc_status: status } });

//   await notify(id, {
//     title: status === KYC_STATUS.VERIFIED ? 'Profile approved' : 'Profile needs changes',
//     body: status === KYC_STATUS.VERIFIED ? 'You are now visible to families' : reason,
//     data: { kyc_status: status },
//   });
//   return { id, kyc_status: status, rejection_reason: status === KYC_STATUS.REJECTED ? reason : null };
// }

// const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// const pad2 = (n) => String(n).padStart(2, '0');

// /**
//  * Turns date-like search text into a regex on the stored date string (YYYY-MM-DD), or null if q is not a date.
//  * Understands: "11 dec", "11th december 2026", "dec 11", "december", "dec 2026", "2026-12-11", "2026-12", "11/12", "11-12-2026".
//  */
// export function dateRegexFromText(text) {
//   const t = text.toLowerCase().trim().replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/[,]/g, ' ').replace(/\s+/g, ' ');
//   let m;
//   if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return new RegExp(`^${m[1]}-${pad2(m[2])}-${pad2(m[3])}$`);
//   if ((m = t.match(/^(\d{4})-(\d{1,2})$/))) return new RegExp(`^${m[1]}-${pad2(m[2])}-`);
//   if ((m = t.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?$/))) {
//     const [d, mo] = [+m[1], +m[2]];
//     if (d < 1 || d > 31 || mo < 1 || mo > 12) return null;
//     return new RegExp(m[3] ? `^${m[3]}-${pad2(mo)}-${pad2(d)}$` : `^\\d{4}-${pad2(mo)}-${pad2(d)}$`);
//   }
//   const mon = (w) => MONTHS.indexOf(w.slice(0, 3)) + 1;
//   const isMonthWord = (w) => /^[a-z]{3,9}$/.test(w) && mon(w) > 0 && 'january february march april may june july august september october november december'.includes(w);
//   if ((m = t.match(/^(\d{1,2}) ([a-z]{3,9})(?: (\d{4}))?$/)) && isMonthWord(m[2])) {
//     return new RegExp(m[3] ? `^${m[3]}-${pad2(mon(m[2]))}-${pad2(m[1])}$` : `^\\d{4}-${pad2(mon(m[2]))}-${pad2(m[1])}$`);
//   }
//   if ((m = t.match(/^([a-z]{3,9}) (\d{1,2})(?: (\d{4}))?$/)) && isMonthWord(m[1])) {
//     return new RegExp(m[3] ? `^${m[3]}-${pad2(mon(m[1]))}-${pad2(m[2])}$` : `^\\d{4}-${pad2(mon(m[1]))}-${pad2(m[2])}$`);
//   }
//   if ((m = t.match(/^([a-z]{3,9})(?: (\d{4}))?$/)) && isMonthWord(m[1])) {
//     return new RegExp(m[2] ? `^${m[2]}-${pad2(mon(m[1]))}-` : `^\\d{4}-${pad2(mon(m[1]))}-`);
//   }
//   return null;
// }

// /** Free-text search over bookings: date, booking id, status, family / Guruji name or phone, pooja, area, address. */
// async function bookingSearchConditions(q) {
//   const safe = escapeRegex(q);
//   const rx = new RegExp(safe, 'i');
//   const [users, poojas, localities] = await Promise.all([
//     User.find({ $or: [{ full_name: rx }, { phone: rx }] }).select('_id').limit(200).lean(),
//     Pooja.find({ $or: [{ 'name.en': rx }, { 'name.mr': rx }] }).select('_id').limit(100).lean(),
//     Locality.find({ $or: [{ 'name.en': rx }, { 'name.mr': rx }, { pincode: rx }] }).select('_id').limit(100).lean(),
//   ]);
//   const userIds = users.map((u) => u._id);
//   const or = [
//     { user_id: { $in: userIds } },
//     { guruji_id: { $in: userIds } },
//     { pooja_id: { $in: poojas.map((p) => p._id) } },
//     { locality_id: { $in: localities.map((l) => l._id) } },
//     { 'address.line': rx },
//     { 'address.landmark': rx },
//     { 'address.pincode': rx },
//   ];
//   const dateRx = dateRegexFromText(q);
//   if (dateRx) or.push({ date: dateRx });
//   if (/^[0-9a-f]{24}$/i.test(q)) or.push({ _id: q });
//   const status = q.toUpperCase().replace(/\s+/g, '_');
//   if (Object.values(S).includes(status)) or.push({ status });
//   return or;
// }

// export async function listBookings({ status, date, guruji_id, needs_reassignment, q, ...rest }) {
//   const pg = getPagination(rest);
//   const filter = {};
//   if (status) filter.status = status;
//   if (date) filter.date = date;
//   if (guruji_id) filter.guruji_id = guruji_id;
//   if (needs_reassignment) filter.needs_reassignment = needs_reassignment === 'true';
//   if (q) filter.$or = await bookingSearchConditions(q);

//   const [rows, total] = await Promise.all([
//     Booking.find(filter)
//       .sort({ createdAt: -1 })
//       .skip(pg.skip)
//       .limit(pg.limit)
//       .populate('user_id', 'full_name phone')
//       .populate('guruji_id', 'full_name phone')
//       .populate('pooja_id', 'name')
//       .populate('locality_id', 'name')
//       .lean(),
//     Booking.countDocuments(filter),
//   ]);

//   return paged(
//     rows.map((b) => ({
//       id: b._id,
//       status: b.status,
//       date: b.date,
//       slot: b.slot,
//       pooja: b.pooja_id?.name,
//       locality: b.locality_id?.name,
//       user: b.user_id && { id: b.user_id._id, full_name: b.user_id.full_name, phone: b.user_id.phone },
//       guruji: b.guruji_id && { id: b.guruji_id._id, full_name: b.guruji_id.full_name, phone: b.guruji_id.phone },
//       address: b.address,
//       price_snapshot: b.price_snapshot,
//       payment: { method: b.payment.method || 'ONLINE', status: b.payment.status, refunded_amount: b.payment.refunded_amount, refund_failed: b.payment.refund_failed || undefined },
//       needs_reassignment: b.needs_reassignment,
//       cancel_reason: b.cancel_reason,
      
//       created_at: b.createdAt,
//     })),
//     total,
//     pg
//   );
// }

// export async function adminLogout({ refresh_token, userId, allDevices = false }) {
//   if (allDevices) {
//     const res = await RefreshToken.updateMany(
//       { user_id: userId, is_revoked: false },
//       { is_revoked: true }
//     );
//     return { revoked_sessions: res.modifiedCount ?? 0 };
//   }

//   if (!refresh_token) throw ApiError.badRequest('refresh_token is required');

//   const res = await RefreshToken.updateOne(
//     { token_hash: hashToken(refresh_token), user_id: userId, is_revoked: false },
//     { is_revoked: true }
//   );
//   if (res.matchedCount === 0) throw ApiError.unauthorized('Refresh token not recognised');
//   return { revoked_sessions: 1 };
// }


import { User } from '../models/User.model.js';
import { GurujiProfile } from '../models/GurujiProfile.model.js';
import { GurujiPooja } from '../models/GurujiPooja.model.js';
import { Booking } from '../models/Booking.model.js';
import { Pooja } from '../models/Pooja.model.js';
import { Locality } from '../models/Locality.model.js';
import { ApiError } from '../utils/ApiError.js';
import { KYC_STATUS, BOOKING_STATUS as S, PAYMENT_STATUS as P, ROLES } from '../config/constants.js';
import { todayIST, addDays } from '../utils/date.js';
import { Subscription } from '../models/Subscription.model.js';
import { getPagination, paged } from '../utils/pagination.js';
import { getSettings } from './settings.service.js';
import { signKycUrl } from '../utils/signedUrl.js';
import { notify } from './notification.service.js';
import * as storage from './storage.service.js';
import { commissionLookup } from './commission.service.js';
import crypto from 'crypto';
import { RefreshToken } from '../models/RefreshToken.model.js';

const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

export async function dashboard() {
  const today = todayIST();
  const [gurujis, pendingKyc, verified, users, todayBookings, byStatus, revenue] = await Promise.all([
    User.countDocuments({ role: ROLES.GURUJI }),
    GurujiProfile.countDocuments({ kyc_status: KYC_STATUS.PENDING, 'kyc.submitted_at': { $ne: null } }),
    GurujiProfile.countDocuments({ kyc_status: KYC_STATUS.VERIFIED }),
    User.countDocuments({ role: ROLES.USER }),
    Booking.countDocuments({ date: today, status: { $in: [S.CONFIRMED, S.STARTED, S.COMPLETED] } }),
    Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Booking.aggregate([
      { $match: { 'payment.status': { $in: [P.PAID, P.PARTIALLY_REFUNDED] } } },
      { $group: { _id: null, convenience_fees: { $sum: '$price_snapshot.convenience_fee' }, tokens_held: { $sum: '$price_snapshot.advance_token' }, count: { $sum: 1 } } },
    ]),
  ]);
  return {
    gurujis: { total: gurujis, verified, pending_kyc: pendingKyc },
    families: users,
    bookings_today: todayBookings,
    bookings_by_status: Object.fromEntries(byStatus.map((r) => [r._id, r.count])),
    revenue: { platform_fees: revenue[0]?.convenience_fees ?? 0, paid_bookings: revenue[0]?.count ?? 0 },
  };
}

// ---------------- enhanced dashboard ----------------
const TZ = '+05:30';
const PAID = [P.PAID, P.PARTIALLY_REFUNDED];
const CANCELLED = [S.CANCELLED_BY_USER, S.CANCELLED_BY_GURUJI, S.DENIED, S.NOT_ACCEPTED];

const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
const percent = (part, total) => (total ? Math.round((part / total) * 1000) / 10 : 0);
const sumIf = (cond, value = 1) => ({ $sum: { $cond: [cond, value, 0] } });
const isPaid = { $in: ['$payment.status', PAID] };

/** Total / active / inactive / new users of one role */
async function userStats(role, range) {
  const [total, inactive, added] = await Promise.all([
    User.countDocuments({ role }),
    User.countDocuments({ role, is_active: false }),
    User.countDocuments({ role, createdAt: range }),
  ]);
  return { total, active: total - inactive, inactive, new_in_period: added };
}

/** Booking numbers for bookings CREATED in the range (unpaid expired holds are left out) */
async function bookingStats(range) {
  const [r] = await Booking.aggregate([
    { $match: { createdAt: range, status: { $nin: [S.PENDING_PAYMENT, S.EXPIRED] } } },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        completed: sumIf({ $eq: ['$status', S.COMPLETED] }),
        cancelled: sumIf({ $in: ['$status', CANCELLED] }),
        completed_value: sumIf({ $eq: ['$status', S.COMPLETED] }, '$price_snapshot.dakshina'),
        platform_fees: sumIf(isPaid, '$price_snapshot.convenience_fee'),
        refunded: { $sum: '$payment.refunded_amount' },
        cod: sumIf({ $eq: ['$payment.method', 'COD'] }),
      },
    },
  ]);
  const { total = 0, completed = 0, cancelled = 0, completed_value = 0, platform_fees = 0, refunded = 0, cod = 0 } = r ?? {};
  return {
    total,
    completed,
    cancelled,
    completion_rate: percent(completed, total),
    cancellation_rate: percent(cancelled, total),
    completed_value,
    platform_fees,
    refunded,
    cod,
    online: total - cod,
  };
}

/** Top 5 by number of completed bookings in the range */
const top = (range, field, collection, nameField) =>
  Booking.aggregate([
    { $match: { createdAt: range, status: S.COMPLETED } },
    { $group: { _id: `$${field}`, bookings: { $sum: 1 }, value: { $sum: '$price_snapshot.dakshina' } } },
    { $sort: { bookings: -1, value: -1 } },
    { $limit: 5 },
    { $lookup: { from: collection, localField: '_id', foreignField: '_id', as: 'ref' } },
    { $project: { _id: 0, id: '$_id', name: { $first: `$ref.${nameField}` }, bookings: 1, value: 1 } },
  ]);

/** GET /admin/dashboard?from=YYYY-MM-DD&to=YYYY-MM-DD  (default: last 30 days) */
export async function enhancedDashboard(query = {}) {
  const to = query.to || todayIST();
  if (!isDate(to)) throw ApiError.badRequest('to must be YYYY-MM-DD');
  const from = query.from || addDays(to, -29);
  if (!isDate(from) || from > to) throw ApiError.badRequest('from must be YYYY-MM-DD and not after to');

  const start = new Date(`${from}T00:00:00${TZ}`);
  const end = new Date(`${to}T23:59:59.999${TZ}`);
  const range = { $gte: start, $lte: end };

  // previous period of the same length, for comparison
  const length = end - start + 1;
  const previousRange = { $gte: new Date(start - length), $lte: new Date(end - length) };

  const now = new Date();
  const nextWeek = new Date(now.getTime() + 7 * 86400000);

  const [basic, families, gurujis, current, previous, trend, topGurujis, topPoojas, topLocalities, kyc, featured, ratings, subs, actions] =
    await Promise.all([
      dashboard(),
      userStats(ROLES.USER, range),
      userStats(ROLES.GURUJI, range),
      bookingStats(range),
      bookingStats(previousRange),
      Booking.aggregate([
        { $match: { createdAt: range, status: { $nin: [S.PENDING_PAYMENT, S.EXPIRED] } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } },
            bookings: { $sum: 1 },
            platform_fees: sumIf(isPaid, '$price_snapshot.convenience_fee'),
          },
        },
        { $sort: { _id: 1 } },
      ]),
      top(range, 'guruji_id', 'users', 'full_name'),
      top(range, 'pooja_id', 'poojas', 'name'),
      top(range, 'locality_id', 'localities', 'name'),
      GurujiProfile.aggregate([{ $group: { _id: '$kyc_status', count: { $sum: 1 } } }]),
      GurujiProfile.countDocuments({ is_featured: true }),
      GurujiProfile.aggregate([{ $group: { _id: null, sum: { $sum: '$rating_sum' }, count: { $sum: '$rating_count' } } }]),
      Subscription.aggregate([
        { $match: { status: 'PAID', 'payment.paid_at': range } },
        { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: '$plan.price' } } },
      ]),
      Promise.all([
        GurujiProfile.countDocuments({ kyc_status: KYC_STATUS.PENDING, 'kyc.submitted_at': { $ne: null } }),
        Booking.countDocuments({ needs_reassignment: true }),
        Booking.countDocuments({ 'payment.refund_failed': true }),
        Booking.countDocuments({ status: S.AWAITING_GURUJI }),
        GurujiProfile.countDocuments({ subscription_expires_at: { $gte: now, $lte: nextWeek } }),
        Booking.countDocuments({ 'review.rating': { $lte: 2 }, 'review.created_at': range }),
      ]),
    ]);

  // fill days with no bookings so charts have no gaps (limited to one year)
  const byDay = new Map(trend.map((t) => [t._id, t]));
  const daily = [];
  for (let d = from; d <= to && daily.length < 366; d = addDays(d, 1)) {
    daily.push({ date: d, bookings: byDay.get(d)?.bookings ?? 0, platform_fees: byDay.get(d)?.platform_fees ?? 0 });
  }

  const change = (key) => (previous[key] ? percent(current[key] - previous[key], previous[key]) : null);
  const [pendingKyc, reassign, refundFailed, awaiting, expiringSoon, lowReviews] = actions;

  return {
    ...basic, // existing fields are unchanged (all-time numbers)
    period: { from, to },
    users: { families, gurujis },
    guruji_details: {
      kyc: Object.fromEntries(kyc.map((k) => [k._id, k.count])),
      featured,
      average_rating: ratings[0]?.count ? Math.round((ratings[0].sum / ratings[0].count) * 100) / 100 : 0,
      total_reviews: ratings[0]?.count ?? 0,
    },
    period_bookings: current,
    change_percent: {
      bookings: change('total'),
      completed: change('completed'),
      platform_fees: change('platform_fees'),
    },
    subscriptions: { sold: subs[0]?.count ?? 0, revenue: subs[0]?.amount ?? 0 },
    daily_trend: daily,
    top_gurujis: topGurujis,
    top_poojas: topPoojas,
    top_localities: topLocalities,
    action_items: {
      pending_kyc: pendingKyc,
      needs_reassignment: reassign,
      failed_refunds: refundFailed,
      awaiting_guruji: awaiting,
      subscriptions_expiring_7_days: expiringSoon,
      low_rating_reviews: lowReviews,
    },
  };
}

/**
 * ALL Gurujis (every user with role GURUJI), including the ones who only logged in and have not saved a
 * profile or uploaded KYC yet. Optional filter: kyc_status = PENDING | VERIFIED | REJECTED.
 * PENDING means "submitted documents and waiting for a decision" (the approval queue).
 */
export async function listGurujis({ kyc_status, q, ...rest }) {
  const pg = getPagination(rest);
  const match = { role: ROLES.GURUJI };
  if (q) {
    const safe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    match.$or = [{ phone: new RegExp(safe) }, { full_name: new RegExp(safe, 'i') }];
  }

  const pipeline = [
    { $match: match },
    { $lookup: { from: GurujiProfile.collection.name, localField: '_id', foreignField: 'user_id', as: 'profile' } },
    { $addFields: { profile: { $arrayElemAt: ['$profile', 0] } } },
    {
      $addFields: {
        eff_status: { $ifNull: ['$profile.kyc_status', { $ifNull: ['$kyc_status', KYC_STATUS.PENDING] }] },
        submitted: { $ne: [{ $ifNull: ['$profile.kyc.submitted_at', null] }, null] },
      },
    },
  ];
  if (kyc_status === KYC_STATUS.PENDING) pipeline.push({ $match: { eff_status: KYC_STATUS.PENDING, submitted: true } });
  else if (kyc_status) pipeline.push({ $match: { eff_status: kyc_status } });

  pipeline.push(
    { $sort: { 'profile.kyc.submitted_at': -1, createdAt: -1 } },
    { $facet: { items: [{ $skip: pg.skip }, { $limit: pg.limit }], total: [{ $count: 'n' }] } }
  );
  const [out] = await User.aggregate(pipeline);
  const total = out?.total?.[0]?.n ?? 0;

  const commissionOf = await commissionLookup();

  return paged(
    (out?.items ?? []).map((u) => ({
      id: u._id,
      full_name: u.full_name ?? null,
      phone: u.phone,
      is_active: u.is_active,
      kyc_status: u.eff_status,
      profile_saved: !!u.profile?.profile_saved_at,
      kyc_submitted: u.submitted,
      kyc_documents_count: kycDocuments(u.profile?.kyc).length,
      documents: kycDocuments(u.profile?.kyc), // so the approval queue can show the files without opening each profile
      experience_years: u.profile?.experience_years ?? null,
      photo_url: storage.photoUrl(u.profile?.photo),
      submitted_at: u.profile?.kyc?.submitted_at ?? null,
      commission: commissionOf(u.commission_id),
      registered_at: u.createdAt,
    })),
    total,
    pg
  );
}

/**
 * Every KYC file the Guruji uploaded, ready for the admin screen: type, label, file type and a short-lived signed link
 * (the files themselves are never public). Empty array = nothing uploaded yet.
 */
function kycDocuments(kyc) {
  const docs = [];
  const add = (type, label, file) => {
    if (!file) return;
    const ext = String(file).split('.').pop().toLowerCase();
    docs.push({ type, label, file_type: ext, is_pdf: ext === 'pdf', url: signKycUrl(file) });
  };
  add('AADHAAR', 'Aadhaar card', kyc?.aadhaar_file);
  (kyc?.certificate_files ?? []).forEach((f, i) => add('CERTIFICATE', `Certificate ${i + 1}`, f));
  return docs;
}

const reviewView = (r) => ({
  rating: r.rating,
  comment: r.comment ?? '',
  images: (r.images ?? []).map(storage.photoUrl),
  created_at: r.created_at,
});

export async function getGuruji(id) {
  const [user, profile, offers] = await Promise.all([
    User.findOne({ _id: id, role: ROLES.GURUJI }).select('full_name phone is_active createdAt kyc_status').lean(),
    GurujiProfile.findOne({ user_id: id }).populate('service_locality_ids', 'name').lean(),
    GurujiPooja.find({ guruji_id: id }).populate('pooja_id', 'name').lean(),
  ]);
  if (!user) throw ApiError.notFound('Guruji not found');
  const reviews = await Booking.find({ guruji_id: id, 'review.rating': { $exists: true } })
    .sort({ 'review.created_at': -1 })
    .limit(20)
    .select('review user_id')
    .populate('user_id', 'full_name')
    .lean();
  const kyc = profile?.kyc ?? {};
  return {
    id: user._id,
    full_name: user.full_name ?? null,
    phone: user.phone,
    is_active: user.is_active,
    registered_at: user.createdAt,
    profile_saved: !!profile?.profile_saved_at,
    photo_url: storage.photoUrl(profile?.photo),
    bio: profile?.bio ?? null,
    experience_years: profile?.experience_years ?? null,
    pathshala_name: profile?.pathshala_name ?? null,
    education: profile?.education ?? [],
    languages: profile?.languages ?? [],
    specializations: profile?.specializations ?? [],
    service_areas: profile?.service_locality_ids ?? [],
    kyc: {
      status: profile?.kyc_status ?? user.kyc_status ?? KYC_STATUS.PENDING,
      rejection_reason: kyc.rejection_reason ?? null,
      submitted_at: kyc.submitted_at ?? null,
      verified_at: kyc.verified_at ?? null,
      // short-lived signed links: the files themselves are never public
      aadhaar_url: signKycUrl(kyc.aadhaar_file),
      certificate_urls: (kyc.certificate_files ?? []).map((f) => signKycUrl(f)),
      documents: kycDocuments(kyc), // same files as one list: type, label, file_type, url
    },
    poojas: offers.filter((o) => o.pooja_id).map((o) => ({
      pooja_id: o.pooja_id._id,
      name: o.pooja_id.name,
      fee_without_samagri: o.fee_without_samagri,
      fee_with_samagri: o.fee_with_samagri,
      is_active: o.is_active,
    })),
    stats: {
      rating_avg: profile?.rating_avg ?? 0,
      rating_count: profile?.rating_count ?? 0,
      total_poojas_completed: profile?.total_poojas_completed ?? 0,
    },
    reviews: reviews.map((r) => ({
      booking_id: r._id,
      reviewer: r.user_id?.full_name ?? null,
      ...reviewView(r.review),
    })),
  };
}

export async function decideKyc(adminId, id, { status, reason }) {
  const profile = await GurujiProfile.findOne({ user_id: id });
  if (!profile) throw ApiError.notFound('Guruji not found');
  if (!profile.kyc.aadhaar_file) throw ApiError.badRequest('Guruji has not uploaded KYC documents');
  if (status === KYC_STATUS.VERIFIED && !profile.profile_saved_at)
    throw ApiError.badRequest('Guruji has not completed the profile yet');

  const settings = await getSettings();
  const set = { kyc_status: status, 'kyc.verified_by': adminId };
  if (status === KYC_STATUS.VERIFIED) {
    set['kyc.verified_at'] = new Date();
    set['kyc.rejection_reason'] = null;
    // free trial starts the first time the Guruji is approved
    if (!profile.trial_ends_at) set.trial_ends_at = new Date(Date.now() + settings.free_trial_days * 86400000);
  } else {
    set['kyc.rejection_reason'] = reason;
    set['kyc.verified_at'] = null;
  }

  await GurujiProfile.updateOne({ _id: profile._id }, { $set: set });
  await User.updateOne({ _id: id }, { $set: { kyc_status: status } });

  await notify(id, {
    title: status === KYC_STATUS.VERIFIED ? 'Profile approved' : 'Profile needs changes',
    body: status === KYC_STATUS.VERIFIED ? 'You are now visible to families' : reason,
    data: { kyc_status: status },
  });
  return { id, kyc_status: status, rejection_reason: status === KYC_STATUS.REJECTED ? reason : null };
}

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad2 = (n) => String(n).padStart(2, '0');

/**
 * Turns date-like search text into a regex on the stored date string (YYYY-MM-DD), or null if q is not a date.
 * Understands: "11 dec", "11th december 2026", "dec 11", "december", "dec 2026", "2026-12-11", "2026-12", "11/12", "11-12-2026".
 */
export function dateRegexFromText(text) {
  const t = text.toLowerCase().trim().replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/[,]/g, ' ').replace(/\s+/g, ' ');
  let m;
  if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return new RegExp(`^${m[1]}-${pad2(m[2])}-${pad2(m[3])}$`);
  if ((m = t.match(/^(\d{4})-(\d{1,2})$/))) return new RegExp(`^${m[1]}-${pad2(m[2])}-`);
  if ((m = t.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?$/))) {
    const [d, mo] = [+m[1], +m[2]];
    if (d < 1 || d > 31 || mo < 1 || mo > 12) return null;
    return new RegExp(m[3] ? `^${m[3]}-${pad2(mo)}-${pad2(d)}$` : `^\\d{4}-${pad2(mo)}-${pad2(d)}$`);
  }
  const mon = (w) => MONTHS.indexOf(w.slice(0, 3)) + 1;
  const isMonthWord = (w) => /^[a-z]{3,9}$/.test(w) && mon(w) > 0 && 'january february march april may june july august september october november december'.includes(w);
  if ((m = t.match(/^(\d{1,2}) ([a-z]{3,9})(?: (\d{4}))?$/)) && isMonthWord(m[2])) {
    return new RegExp(m[3] ? `^${m[3]}-${pad2(mon(m[2]))}-${pad2(m[1])}$` : `^\\d{4}-${pad2(mon(m[2]))}-${pad2(m[1])}$`);
  }
  if ((m = t.match(/^([a-z]{3,9}) (\d{1,2})(?: (\d{4}))?$/)) && isMonthWord(m[1])) {
    return new RegExp(m[3] ? `^${m[3]}-${pad2(mon(m[1]))}-${pad2(m[2])}$` : `^\\d{4}-${pad2(mon(m[1]))}-${pad2(m[2])}$`);
  }
  if ((m = t.match(/^([a-z]{3,9})(?: (\d{4}))?$/)) && isMonthWord(m[1])) {
    return new RegExp(m[2] ? `^${m[2]}-${pad2(mon(m[1]))}-` : `^\\d{4}-${pad2(mon(m[1]))}-`);
  }
  return null;
}

/** Free-text search over bookings: date, booking id, status, family / Guruji name or phone, pooja, area, address. */
async function bookingSearchConditions(q) {
  const safe = escapeRegex(q);
  const rx = new RegExp(safe, 'i');
  const [users, poojas, localities] = await Promise.all([
    User.find({ $or: [{ full_name: rx }, { phone: rx }] }).select('_id').limit(200).lean(),
    Pooja.find({ $or: [{ 'name.en': rx }, { 'name.mr': rx }] }).select('_id').limit(100).lean(),
    Locality.find({ $or: [{ 'name.en': rx }, { 'name.mr': rx }, { pincode: rx }] }).select('_id').limit(100).lean(),
  ]);
  const userIds = users.map((u) => u._id);
  const or = [
    { user_id: { $in: userIds } },
    { guruji_id: { $in: userIds } },
    { pooja_id: { $in: poojas.map((p) => p._id) } },
    { locality_id: { $in: localities.map((l) => l._id) } },
    { 'address.line': rx },
    { 'address.landmark': rx },
    { 'address.pincode': rx },
  ];
  const dateRx = dateRegexFromText(q);
  if (dateRx) or.push({ date: dateRx });
  if (/^[0-9a-f]{24}$/i.test(q)) or.push({ _id: q });
  const status = q.toUpperCase().replace(/\s+/g, '_');
  if (Object.values(S).includes(status)) or.push({ status });
  return or;
}

export async function listBookings({ status, date, guruji_id, needs_reassignment, q, ...rest }) {
  const pg = getPagination(rest);
  const filter = {};
  if (status) filter.status = status;
  if (date) filter.date = date;
  if (guruji_id) filter.guruji_id = guruji_id;
  if (needs_reassignment) filter.needs_reassignment = needs_reassignment === 'true';
  if (q) filter.$or = await bookingSearchConditions(q);

  const [rows, total] = await Promise.all([
    Booking.find(filter)
      .sort({ createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit)
      .populate('user_id', 'full_name phone')
      .populate('guruji_id', 'full_name phone')
      .populate('pooja_id', 'name')
      .populate('locality_id', 'name')
      .lean(),
    Booking.countDocuments(filter),
  ]);

  return paged(
    rows.map((b) => ({
      id: b._id,
      status: b.status,
      date: b.date,
      slot: b.slot,
      pooja: b.pooja_id?.name,
      locality: b.locality_id?.name,
      user: b.user_id && { id: b.user_id._id, full_name: b.user_id.full_name, phone: b.user_id.phone },
      guruji: b.guruji_id && { id: b.guruji_id._id, full_name: b.guruji_id.full_name, phone: b.guruji_id.phone },
      address: b.address,
      price_snapshot: b.price_snapshot,
      payment: { method: b.payment.method || 'ONLINE', status: b.payment.status, refunded_amount: b.payment.refunded_amount, refund_failed: b.payment.refund_failed || undefined },
      needs_reassignment: b.needs_reassignment,
      cancel_reason: b.cancel_reason,
      review: b.review?.rating ? reviewView(b.review) : null,
      created_at: b.createdAt,
    })),
    total,
    pg
  );
}

export async function adminLogout({ refresh_token, userId, allDevices = false }) {
  if (allDevices) {
    const res = await RefreshToken.updateMany(
      { user_id: userId, is_revoked: false },
      { is_revoked: true }
    );
    return { revoked_sessions: res.modifiedCount ?? 0 };
  }

  if (!refresh_token) throw ApiError.badRequest('refresh_token is required');

  const res = await RefreshToken.updateOne(
    { token_hash: hashToken(refresh_token), user_id: userId, is_revoked: false },
    { is_revoked: true }
  );
  if (res.matchedCount === 0) throw ApiError.unauthorized('Refresh token not recognised');
  return { revoked_sessions: 1 };
}