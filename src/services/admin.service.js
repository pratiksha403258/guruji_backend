// import { User } from '../models/User.model.js';
// import { GurujiProfile } from '../models/GurujiProfile.model.js';
// import { GurujiPooja } from '../models/GurujiPooja.model.js';
// import { Booking } from '../models/Booking.model.js';
// import { Pooja } from '../models/Pooja.model.js';
// import { Locality } from '../models/Locality.model.js';
// import { ApiError } from '../utils/ApiError.js';
// import { KYC_STATUS, BOOKING_STATUS as S, PAYMENT_STATUS as P, ROLES } from '../config/constants.js';
// import { todayIST } from '../utils/date.js';
// import { getPagination, paged } from '../utils/pagination.js';
// import { getSettings } from './settings.service.js';
// import { signKycUrl } from '../utils/signedUrl.js';
// import { notify } from './notification.service.js';
// import * as storage from './storage.service.js';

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

//   return paged(
//     (out?.items ?? []).map((u) => ({
//       id: u._id,
//       full_name: u.full_name ?? null,
//       phone: u.phone,
//       is_active: u.is_active,
//       kyc_status: u.eff_status,
//       profile_saved: !!u.profile?.profile_saved_at,
//       kyc_submitted: u.submitted,
//       experience_years: u.profile?.experience_years ?? null,
//       photo_url: storage.photoUrl(u.profile?.photo),
//       submitted_at: u.profile?.kyc?.submitted_at ?? null,
//       registered_at: u.createdAt,
//     })),
//     total,
//     pg
//   );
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





import { User } from '../models/User.model.js';
import { GurujiProfile } from '../models/GurujiProfile.model.js';
import { GurujiPooja } from '../models/GurujiPooja.model.js';
import { Booking } from '../models/Booking.model.js';
import { Pooja } from '../models/Pooja.model.js';
import { Locality } from '../models/Locality.model.js';
import { ApiError } from '../utils/ApiError.js';
import { KYC_STATUS, BOOKING_STATUS as S, PAYMENT_STATUS as P, ROLES } from '../config/constants.js';
import { todayIST } from '../utils/date.js';
import { getPagination, paged } from '../utils/pagination.js';
import { getSettings } from './settings.service.js';
import { signKycUrl } from '../utils/signedUrl.js';
import { notify } from './notification.service.js';
import * as storage from './storage.service.js';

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

export async function getGuruji(id) {
  const [user, profile, offers] = await Promise.all([
    User.findOne({ _id: id, role: ROLES.GURUJI }).select('full_name phone is_active createdAt kyc_status').lean(),
    GurujiProfile.findOne({ user_id: id }).populate('service_locality_ids', 'name').lean(),
    GurujiPooja.find({ guruji_id: id }).populate('pooja_id', 'name').lean(),
  ]);
  if (!user) throw ApiError.notFound('Guruji not found');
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