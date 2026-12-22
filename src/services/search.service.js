// import mongoose from 'mongoose';
// import { GurujiProfile } from '../models/GurujiProfile.model.js';
// import { GurujiPooja } from '../models/GurujiPooja.model.js';
// import { Pooja } from '../models/Pooja.model.js';
// import { Locality } from '../models/Locality.model.js';
// import { AvailabilityBlock } from '../models/AvailabilityBlock.model.js';
// import { Booking } from '../models/Booking.model.js';
// import { ApiError } from '../utils/ApiError.js';
// import { KYC_STATUS, BLOCK_SLOTS } from '../config/constants.js';
// import { getPagination, paged } from '../utils/pagination.js';
// import { getSettings, listingFilter } from './settings.service.js';
// import { releaseExpiredLocks, assertDateBookable, slotTooSoon } from './booking.service.js';
// import * as storage from './storage.service.js';
// import { populateUser, pickFilters, extraProfileFilter, pageProfiles, applyMaxFee } from './searchFilters.js';

// /** Fields a family may see. The phone number is NEVER part of this. */
// const card = (profile, user, fees) => ({
//   id: profile.user_id,
//   full_name: user?.full_name ?? null,
//   full_name_mr: user?.full_name_mr ?? null,
//   photo_url: storage.photoUrl(profile.photo),
//   experience_years: profile.experience_years,
//   pathshala_name: profile.pathshala_name,
//   languages: profile.languages,
//   specializations: profile.specializations,
//   education: profile.education,
//   rating_avg: profile.rating_avg,
//   rating_count: profile.rating_count,
//   total_poojas_completed: profile.total_poojas_completed,
//   is_featured: profile.is_featured,
//   ...(fees && {
//     fee_without_samagri: fees.fee_without_samagri,
//     fee_with_samagri: fees.fee_with_samagri,
//     duration_min: fees.duration_min,
//   }),
// });

// /**
//  * Gurujis who can take a pooja at a place, date and slot.
//  * Extra optional filters: q (name / pathshala / specialization), language, min_rating, min_experience,
//  * max_fee (+ with_samagri to choose which fee), sort = recommended | rating | experience | price_low | price_high.
//  */
// export async function searchGurujis({ pooja_id, locality_id, date, slot, ...rest }) {
//   assertDateBookable(date);
//   const pg = getPagination(rest);
//   const f = pickFilters(rest);
//   if (slotTooSoon(date, slot)) return paged([], 0, pg); // slot starts too soon to be booked

//   const [pooja, locality, settings] = await Promise.all([
//     Pooja.exists({ _id: pooja_id, is_active: true }),
//     Locality.exists({ _id: locality_id, is_active: true }),
//     getSettings(),
//   ]);
//   if (!pooja) throw ApiError.notFound('Pooja not found');
//   if (!locality) throw ApiError.notFound('Locality not found');

//   await releaseExpiredLocks({ date, slot }); // expired payment locks must not hide Gurujis

//   const offers = applyMaxFee(await GurujiPooja.find({ pooja_id, is_active: true }).lean(), f);
//   const offerByGuruji = new Map(offers.map((o) => [String(o.guruji_id), o]));
//   const candidateIds = offers.map((o) => o.guruji_id);

//   // Busy = calendar block (this slot or full day) OR an active booking holding this slot
//   const [blocked, booked] = await Promise.all([
//     AvailabilityBlock.distinct('guruji_id', {
//       guruji_id: { $in: candidateIds },
//       date,
//       slot: { $in: [slot, BLOCK_SLOTS.FULL] },
//     }),
//     Booking.distinct('guruji_id', { guruji_id: { $in: candidateIds }, date, slot, slot_active: true }),
//   ]);
//   const busy = new Set([...blocked, ...booked].map(String));
//   const freeIds = candidateIds.filter((id) => !busy.has(String(id)));

//   const filter = {
//     user_id: { $in: freeIds },
//     kyc_status: KYC_STATUS.VERIFIED,
//     service_locality_ids: locality_id,
//     ...listingFilter(settings),
//     ...(await extraProfileFilter(f)),
//   };

//   const { rows, total } = await pageProfiles({ filter, f, pg, offerBy: offerByGuruji });
//   const items = rows.map((p) => card({ ...p, user_id: p.user_id._id }, p.user_id, offerByGuruji.get(String(p.user_id._id))));
//   return paged(items, total, pg);
// }

// export async function compareGurujis({ ids, pooja_id }) {
//   const settings = await getSettings();
//   const profiles = await GurujiProfile.find({
//     user_id: { $in: ids },
//     kyc_status: KYC_STATUS.VERIFIED,
//     ...listingFilter(settings),
//   })
//     .populate(populateUser)
//     .lean();
//   const offers = await GurujiPooja.find({ guruji_id: { $in: ids }, pooja_id, is_active: true }).lean();
//   const offerBy = new Map(offers.map((o) => [String(o.guruji_id), o]));

//   const items = profiles
//     .filter((p) => p.user_id && offerBy.has(String(p.user_id._id)))
//     .map((p) => card({ ...p, user_id: p.user_id._id }, p.user_id, offerBy.get(String(p.user_id._id))));
//   if (items.length < 2) throw ApiError.badRequest('Selected Gurujis are not available for comparison');
//   return { pooja_id, items };
// }

// export async function getPublicGuruji(id) {
//   const settings = await getSettings();
//   const profile = await GurujiProfile.findOne({ user_id: id, kyc_status: KYC_STATUS.VERIFIED, ...listingFilter(settings) })
//     .populate(populateUser)
//     .lean();
//   if (!profile?.user_id) throw ApiError.notFound('Guruji not found');

//   const [offers, reviews, localities] = await Promise.all([
//   GurujiPooja.find({ guruji_id: id, is_active: true }).populate('pooja_id', 'name category icon_url is_active is_custom').lean(),
//     Booking.find({ guruji_id: id, 'review.rating': { $exists: true } })
//       .sort({ 'review.created_at': -1 })
//       .limit(10)
//       .select('review user_id')
//       .populate('user_id', 'full_name')
//       .lean(),
//     Locality.find({ _id: { $in: profile.service_locality_ids } }).select('name pincode').lean(),
//   ]);

//   return {
//     ...card({ ...profile, user_id: profile.user_id._id }, profile.user_id),
//     bio: profile.bio,
//     service_areas: localities,
//     poojas: offers
//       .filter((o) => o.pooja_id?.is_active)
//       .map((o) => ({
//         pooja_id: o.pooja_id._id,
//         name: o.pooja_id.name,
//         category: o.pooja_id.category,
//         is_custom: !!o.pooja_id.is_custom,
//         fee_without_samagri: o.fee_without_samagri,
//         fee_with_samagri: o.fee_with_samagri,
//         duration_min: o.duration_min,
//       })),
//     reviews: reviews.map((r) => ({
//       rating: r.review.rating,
//       comment: r.review.comment,
//       created_at: r.review.created_at,
//       reviewer: r.user_id?.full_name ? r.user_id.full_name.split(' ')[0] : 'Devotee', // first name only
//     })),
//   };
// }

// /**
//  * Browse Gurujis without a date. All filters optional: pooja_id, locality_id, q, language, min_rating,
//  * min_experience, max_fee / price sort (need pooja_id), with_samagri, sort.
//  * When pooja_id is given each card also carries that pooja's fees.
//  */
// export async function listGurujis({ pooja_id, locality_id, ...rest }) {
//   const pg = getPagination(rest);
//   const f = pickFilters(rest);
//   const settings = await getSettings();

//   const filter = { kyc_status: KYC_STATUS.VERIFIED, ...listingFilter(settings), ...(await extraProfileFilter(f)) };
//   if (locality_id) filter.service_locality_ids = locality_id;

//   let offerBy = new Map();
//   if (pooja_id) {
//     const offers = applyMaxFee(await GurujiPooja.find({ pooja_id, is_active: true }).lean(), f);
//     offerBy = new Map(offers.map((o) => [String(o.guruji_id), o]));
//     filter.user_id = { $in: offers.map((o) => o.guruji_id) };
//   }

//   const { rows, total } = await pageProfiles({ filter, f, pg, offerBy });
//   const items = rows.map((p) => card({ ...p, user_id: p.user_id._id }, p.user_id, offerBy.get(String(p.user_id._id))));
//   return paged(items, total, pg);
// }
// /** Reviews of one Guruji, newest first, with rating summary (customers: publicOnly = true, the Guruji himself: false). */
// export async function listGurujiReviews(gurujiId, q = {}, { publicOnly = true } = {}) {
//   const pg = getPagination(q);
//   const gid = new mongoose.Types.ObjectId(String(gurujiId));

//   const profileFilter = { user_id: gid };
//   if (publicOnly) Object.assign(profileFilter, { kyc_status: KYC_STATUS.VERIFIED, ...listingFilter(await getSettings()) });
//   const profile = await GurujiProfile.findOne(profileFilter).select('rating_avg rating_count').lean();
//   if (!profile) throw ApiError.notFound('Guruji not found');

//   const filter = { guruji_id: gid, 'review.rating': { $exists: true } };
//   const [rows, total, dist] = await Promise.all([
//     Booking.find(filter)
//       .sort({ 'review.created_at': -1, _id: -1 })
//       .skip(pg.skip)
//       .limit(pg.limit)
//       .select('review user_id pooja_id date')
//       .populate('user_id', 'full_name')
//       .populate('pooja_id', 'name')
//       .lean(),
//     Booking.countDocuments(filter),
//     Booking.aggregate([{ $match: filter }, { $group: { _id: '$review.rating', count: { $sum: 1 } } }]),
//   ]);

//   const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
//   for (const d of dist) distribution[d._id] = d.count;

//   const items = rows.map((r) => ({
//     rating: r.review.rating,
//     comment: r.review.comment || '',
//     created_at: r.review.created_at,
//     reviewer: r.user_id?.full_name ? r.user_id.full_name.split(' ')[0] : 'Devotee',
//     pooja: r.pooja_id?.name,
//     booking_date: r.date,
//   }));

//   return {
//     summary: { rating_avg: profile.rating_avg, rating_count: profile.rating_count, distribution },
//     ...paged(items, total, pg),
//   };
// }

// import { GurujiProfile } from '../models/GurujiProfile.model.js';
// import { GurujiPooja } from '../models/GurujiPooja.model.js';
// import { Pooja } from '../models/Pooja.model.js';
// import { Locality } from '../models/Locality.model.js';
// import { AvailabilityBlock } from '../models/AvailabilityBlock.model.js';
// import { Booking } from '../models/Booking.model.js';
// import { ApiError } from '../utils/ApiError.js';
// import { KYC_STATUS, BLOCK_SLOTS } from '../config/constants.js';
// import { getPagination, paged } from '../utils/pagination.js';
// import { getSettings, listingFilter } from './settings.service.js';
// import { releaseExpiredLocks, assertDateBookable, slotTooSoon } from './booking.service.js';
// import * as storage from './storage.service.js';

// /** Fields a family may see. The phone number is NEVER part of this. */
// const card = (profile, user, fees) => ({
//   id: profile.user_id,
//   full_name: user?.full_name ?? null,
//   photo_url: storage.photoUrl(profile.photo),
//   experience_years: profile.experience_years,
//   pathshala_name: profile.pathshala_name,
//   languages: profile.languages,
//   specializations: profile.specializations,
//   education: profile.education,
//   rating_avg: profile.rating_avg,
//   rating_count: profile.rating_count,
//   total_poojas_completed: profile.total_poojas_completed,
//   is_featured: profile.is_featured,
//   ...(fees && {
//     fee_without_samagri: fees.fee_without_samagri,
//     fee_with_samagri: fees.fee_with_samagri,
//     duration_min: fees.duration_min,
//   }),
// });

// const populateUser = { path: 'user_id', select: 'full_name is_active', match: { is_active: true } };

// export async function searchGurujis({ pooja_id, locality_id, date, slot, ...q }) {
//   assertDateBookable(date);
//   const pg = getPagination(q);
//   if (slotTooSoon(date, slot)) return paged([], 0, pg); // slot starts too soon to be booked

//   const [pooja, locality, settings] = await Promise.all([
//     Pooja.exists({ _id: pooja_id, is_active: true }),
//     Locality.exists({ _id: locality_id, is_active: true }),
//     getSettings(),
//   ]);
//   if (!pooja) throw ApiError.notFound('Pooja not found');
//   if (!locality) throw ApiError.notFound('Locality not found');

//   await releaseExpiredLocks({ date, slot }); // expired payment locks must not hide Gurujis

//   const offers = await GurujiPooja.find({ pooja_id, is_active: true }).lean();
//   const offerByGuruji = new Map(offers.map((o) => [String(o.guruji_id), o]));
//   const candidateIds = offers.map((o) => o.guruji_id);

//   // Busy = calendar block (this slot or full day) OR an active booking holding this slot
//   const [blocked, booked] = await Promise.all([
//     AvailabilityBlock.distinct('guruji_id', {
//       guruji_id: { $in: candidateIds },
//       date,
//       slot: { $in: [slot, BLOCK_SLOTS.FULL] },
//     }),
//     Booking.distinct('guruji_id', { guruji_id: { $in: candidateIds }, date, slot, slot_active: true }),
//   ]);
//   const busy = new Set([...blocked, ...booked].map(String));
//   const freeIds = candidateIds.filter((id) => !busy.has(String(id)));

//   const filter = {
//     user_id: { $in: freeIds },
//     kyc_status: KYC_STATUS.VERIFIED,
//     service_locality_ids: locality_id,
//     ...listingFilter(settings),
//   };

//   const [rows, total] = await Promise.all([
//     GurujiProfile.find(filter)
//       .sort({ is_featured: -1, rating_avg: -1, total_poojas_completed: -1, _id: 1 })
//       .skip(pg.skip)
//       .limit(pg.limit)
//       .populate(populateUser)
//       .lean(),
//     GurujiProfile.countDocuments(filter),
//   ]);

//   const items = rows
//     .filter((p) => p.user_id) // inactive users are dropped by populate match
//     .map((p) => card({ ...p, user_id: p.user_id._id }, p.user_id, offerByGuruji.get(String(p.user_id._id))));
//   return paged(items, total, pg);
// }

// export async function compareGurujis({ ids, pooja_id }) {
//   const settings = await getSettings();
//   const profiles = await GurujiProfile.find({
//     user_id: { $in: ids },
//     kyc_status: KYC_STATUS.VERIFIED,
//     ...listingFilter(settings),
//   })
//     .populate(populateUser)
//     .lean();
//   const offers = await GurujiPooja.find({ guruji_id: { $in: ids }, pooja_id, is_active: true }).lean();
//   const offerBy = new Map(offers.map((o) => [String(o.guruji_id), o]));

//   const items = profiles
//     .filter((p) => p.user_id && offerBy.has(String(p.user_id._id)))
//     .map((p) => card({ ...p, user_id: p.user_id._id }, p.user_id, offerBy.get(String(p.user_id._id))));
//   if (items.length < 2) throw ApiError.badRequest('Selected Gurujis are not available for comparison');
//   return { pooja_id, items };
// }

// export async function getPublicGuruji(id) {
//   const settings = await getSettings();
//   const profile = await GurujiProfile.findOne({ user_id: id, kyc_status: KYC_STATUS.VERIFIED, ...listingFilter(settings) })
//     .populate(populateUser)
//     .lean();
//   if (!profile?.user_id) throw ApiError.notFound('Guruji not found');

//   const [offers, reviews, localities] = await Promise.all([
//     GurujiPooja.find({ guruji_id: id, is_active: true }).populate('pooja_id', 'name category icon_url is_active').lean(),
//     Booking.find({ guruji_id: id, 'review.rating': { $exists: true } })
//       .sort({ 'review.created_at': -1 })
//       .limit(10)
//       .select('review user_id')
//       .populate('user_id', 'full_name')
//       .lean(),
//     Locality.find({ _id: { $in: profile.service_locality_ids } }).select('name pincode').lean(),
//   ]);

//   return {
//     ...card({ ...profile, user_id: profile.user_id._id }, profile.user_id),
//     bio: profile.bio,
//     service_areas: localities,
//     poojas: offers
//       .filter((o) => o.pooja_id?.is_active)
//       .map((o) => ({
//         pooja_id: o.pooja_id._id,
//         name: o.pooja_id.name,
//         category: o.pooja_id.category,
//         fee_without_samagri: o.fee_without_samagri,
//         fee_with_samagri: o.fee_with_samagri,
//         duration_min: o.duration_min,
//       })),
//     reviews: reviews.map((r) => ({
//       rating: r.review.rating,
//       comment: r.review.comment,
//       created_at: r.review.created_at,
//       reviewer: r.user_id?.full_name ? r.user_id.full_name.split(' ')[0] : 'Devotee', // first name only
//     })),
//   };
// }

// export async function listGurujis({ pooja_id, locality_id, ...q }) {
//   const pg = getPagination(q);
//   const settings = await getSettings();

//   const filter = { kyc_status: KYC_STATUS.VERIFIED, ...listingFilter(settings) };
//   if (locality_id) filter.service_locality_ids = locality_id;
//   if (pooja_id) {
//     const ids = await GurujiPooja.distinct('guruji_id', { pooja_id, is_active: true });
//     filter.user_id = { $in: ids };
//   }

//   const [rows, total] = await Promise.all([
//     GurujiProfile.find(filter)
//       .sort({ is_featured: -1, rating_avg: -1, total_poojas_completed: -1, _id: 1 })
//       .skip(pg.skip)
//       .limit(pg.limit)
//       .populate(populateUser)
//       .lean(),
//     GurujiProfile.countDocuments(filter),
//   ]);

//   const items = rows
//     .filter((p) => p.user_id)
//     .map((p) => card({ ...p, user_id: p.user_id._id }, p.user_id));
//   return paged(items, total, pg);
// }



import mongoose from 'mongoose';
import { GurujiProfile } from '../models/GurujiProfile.model.js';
import { GurujiPooja } from '../models/GurujiPooja.model.js';
import { Pooja } from '../models/Pooja.model.js';
import { Locality } from '../models/Locality.model.js';
import { AvailabilityBlock } from '../models/AvailabilityBlock.model.js';
import { Booking } from '../models/Booking.model.js';
import { ApiError } from '../utils/ApiError.js';
import { KYC_STATUS, BLOCK_SLOTS } from '../config/constants.js';
import { getPagination, paged } from '../utils/pagination.js';
import { getSettings, listingFilter } from './settings.service.js';
import { releaseExpiredLocks, assertDateBookable, slotTooSoon } from './booking.service.js';
import * as storage from './storage.service.js';
import { populateUser, pickFilters, extraProfileFilter, pageProfiles, applyMaxFee } from './searchFilters.js';

/** Fields a family may see. The phone number is NEVER part of this. */
const card = (profile, user, fees) => ({
  id: profile.user_id,
  full_name: user?.full_name ?? null,
  full_name_mr: user?.full_name_mr ?? null,
  photo_url: storage.photoUrl(profile.photo),
  experience_years: profile.experience_years,
  pathshala_name: profile.pathshala_name,
  languages: profile.languages,
  specializations: profile.specializations,
  education: profile.education,
  rating_avg: profile.rating_avg,
  rating_count: profile.rating_count,
  total_poojas_completed: profile.total_poojas_completed,
  is_featured: profile.is_featured,
  ...(fees && {
    fee_without_samagri: fees.fee_without_samagri,
    fee_with_samagri: fees.fee_with_samagri,
    duration_min: fees.duration_min,
  }),
});

/**
 * Gurujis who can take a pooja at a place, date and slot.
 * Extra optional filters: q (name / pathshala / specialization), language, min_rating, min_experience,
 * max_fee (+ with_samagri to choose which fee), sort = recommended | rating | experience | price_low | price_high.
 */
export async function searchGurujis({ pooja_id, locality_id, date, slot, ...rest }) {
  assertDateBookable(date);
  const pg = getPagination(rest);
  const f = pickFilters(rest);
  if (slotTooSoon(date, slot)) return paged([], 0, pg); // slot starts too soon to be booked

  const [pooja, locality, settings] = await Promise.all([
    Pooja.exists({ _id: pooja_id, is_active: true }),
    Locality.exists({ _id: locality_id, is_active: true }),
    getSettings(),
  ]);
  if (!pooja) throw ApiError.notFound('Pooja not found');
  if (!locality) throw ApiError.notFound('Locality not found');

  await releaseExpiredLocks({ date, slot }); // expired payment locks must not hide Gurujis

  const offers = applyMaxFee(await GurujiPooja.find({ pooja_id, is_active: true }).lean(), f);
  const offerByGuruji = new Map(offers.map((o) => [String(o.guruji_id), o]));
  const candidateIds = offers.map((o) => o.guruji_id);

  // Busy = calendar block (this slot or full day) OR an active booking holding this slot
  const [blocked, booked] = await Promise.all([
    AvailabilityBlock.distinct('guruji_id', {
      guruji_id: { $in: candidateIds },
      date,
      slot: { $in: [slot, BLOCK_SLOTS.FULL] },
    }),
    Booking.distinct('guruji_id', { guruji_id: { $in: candidateIds }, date, slot, slot_active: true }),
  ]);
  const busy = new Set([...blocked, ...booked].map(String));
  const freeIds = candidateIds.filter((id) => !busy.has(String(id)));

  const filter = {
    user_id: { $in: freeIds },
    kyc_status: KYC_STATUS.VERIFIED,
    service_locality_ids: locality_id,
    ...listingFilter(settings),
    ...(await extraProfileFilter(f)),
  };

  const { rows, total } = await pageProfiles({ filter, f, pg, offerBy: offerByGuruji });
  const items = rows.map((p) => card({ ...p, user_id: p.user_id._id }, p.user_id, offerByGuruji.get(String(p.user_id._id))));
  return paged(items, total, pg);
}

export async function compareGurujis({ ids, pooja_id }) {
  const settings = await getSettings();
  const profiles = await GurujiProfile.find({
    user_id: { $in: ids },
    kyc_status: KYC_STATUS.VERIFIED,
    ...listingFilter(settings),
  })
    .populate(populateUser)
    .lean();
  const offers = await GurujiPooja.find({ guruji_id: { $in: ids }, pooja_id, is_active: true }).lean();
  const offerBy = new Map(offers.map((o) => [String(o.guruji_id), o]));

  const items = profiles
    .filter((p) => p.user_id && offerBy.has(String(p.user_id._id)))
    .map((p) => card({ ...p, user_id: p.user_id._id }, p.user_id, offerBy.get(String(p.user_id._id))));
  if (items.length < 2) throw ApiError.badRequest('Selected Gurujis are not available for comparison');
  return { pooja_id, items };
}

export async function getPublicGuruji(id) {
  const settings = await getSettings();
  const profile = await GurujiProfile.findOne({ user_id: id, kyc_status: KYC_STATUS.VERIFIED, ...listingFilter(settings) })
    .populate(populateUser)
    .lean();
  if (!profile?.user_id) throw ApiError.notFound('Guruji not found');

  const [offers, reviews, localities] = await Promise.all([
  GurujiPooja.find({ guruji_id: id, is_active: true }).populate('pooja_id', 'name category icon_url is_active is_custom').lean(),
    Booking.find({ guruji_id: id, 'review.rating': { $exists: true } })
      .sort({ 'review.created_at': -1 })
      .limit(10)
      .select('review user_id')
      .populate('user_id', 'full_name full_name_mr')
      .lean(),
    Locality.find({ _id: { $in: profile.service_locality_ids } }).select('name pincode').lean(),
  ]);

  return {
    ...card({ ...profile, user_id: profile.user_id._id }, profile.user_id),
    bio: profile.bio,
    service_areas: localities,
    poojas: offers
      .filter((o) => o.pooja_id?.is_active)
      .map((o) => ({
        pooja_id: o.pooja_id._id,
        name: o.pooja_id.name,
        category: o.pooja_id.category,
        is_custom: !!o.pooja_id.is_custom,
        fee_without_samagri: o.fee_without_samagri,
        fee_with_samagri: o.fee_with_samagri,
        duration_min: o.duration_min,
      })),
    reviews: reviews.map((r) => ({
      rating: r.review.rating,
      comment: r.review.comment,
      created_at: r.review.created_at,
      reviewer: r.user_id?.full_name ? r.user_id.full_name.split(' ')[0] : 'Devotee',
      reviewer_mr: r.user_id?.full_name_mr?.split(' ')[0] ?? null, // first name only
    })),
  };
}

/**
 * Browse Gurujis without a date. All filters optional: pooja_id, locality_id, q, language, min_rating,
 * min_experience, max_fee / price sort (need pooja_id), with_samagri, sort.
 * When pooja_id is given each card also carries that pooja's fees.
 */
export async function listGurujis({ pooja_id, locality_id, q, ...rest }) {
  const pg = getPagination(rest);
  const f = pickFilters(rest);
  const settings = await getSettings();

  const filter = { kyc_status: KYC_STATUS.VERIFIED, ...listingFilter(settings), ...(await extraProfileFilter(f)) };
  if (locality_id) filter.service_locality_ids = locality_id;

  // If text query provided without pooja_id, match poojas by name
  if (!pooja_id && q) {
    const rx = new RegExp(q.trim(), 'i');
    const matchingPoojas = await Pooja.find({
      is_active: true,
      $or: [{ 'name.en': rx }, { 'name.mr': rx }],
    }).select('_id').lean();

    if (matchingPoojas.length) {
      const offers = await GurujiPooja.find({
        pooja_id: { $in: matchingPoojas.map((p) => p._id) },
        is_active: true,
      }).lean();
      const gurujiIds = [...new Set(offers.map((o) => String(o.guruji_id)))];
      filter.user_id = { $in: gurujiIds };
      const offerBy = new Map(offers.map((o) => [String(o.guruji_id), o]));
      const { rows, total } = await pageProfiles({ filter, f, pg, offerBy });
      const items = rows.map((p) => card({ ...p, user_id: p.user_id._id }, p.user_id, offerBy.get(String(p.user_id._id))));
      return paged(items, total, pg);
    }
  }

  let offerBy = new Map();
  if (pooja_id) {
    const offers = applyMaxFee(await GurujiPooja.find({ pooja_id, is_active: true }).lean(), f);
    offerBy = new Map(offers.map((o) => [String(o.guruji_id), o]));
    filter.user_id = { $in: offers.map((o) => o.guruji_id) };
  }

  const { rows, total } = await pageProfiles({ filter, f, pg, offerBy });
  const items = rows.map((p) => card({ ...p, user_id: p.user_id._id }, p.user_id, offerBy.get(String(p.user_id._id))));
  return paged(items, total, pg);
<<<<<<< HEAD
=======
}
/** Reviews of one Guruji, newest first, with rating summary (customers: publicOnly = true, the Guruji himself: false). */
export async function listGurujiReviews(gurujiId, q = {}, { publicOnly = true } = {}) {
  const pg = getPagination(q);
  const gid = new mongoose.Types.ObjectId(String(gurujiId));

  const profileFilter = { user_id: gid };
  if (publicOnly) Object.assign(profileFilter, { kyc_status: KYC_STATUS.VERIFIED, ...listingFilter(await getSettings()) });
  const profile = await GurujiProfile.findOne(profileFilter).select('rating_avg rating_count').lean();
  if (!profile) throw ApiError.notFound('Guruji not found');

  const filter = { guruji_id: gid, 'review.rating': { $exists: true } };
  const [rows, total, dist] = await Promise.all([
    Booking.find(filter)
      .sort({ 'review.created_at': -1, _id: -1 })
      .skip(pg.skip)
      .limit(pg.limit)
      .select('review user_id pooja_id date')
      .populate('user_id', 'full_name full_name_mr')
      .populate('pooja_id', 'name')
      .lean(),
    Booking.countDocuments(filter),
    Booking.aggregate([{ $match: filter }, { $group: { _id: '$review.rating', count: { $sum: 1 } } }]),
  ]);

  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const d of dist) distribution[d._id] = d.count;

  const items = rows.map((r) => ({
    rating: r.review.rating,
    comment: r.review.comment || '',
    created_at: r.review.created_at,
    reviewer: r.user_id?.full_name ? r.user_id.full_name.split(' ')[0] : 'Devotee',
    reviewer_mr: r.user_id?.full_name_mr?.split(' ')[0] ?? null,
    pooja: r.pooja_id?.name,
    booking_date: r.date,
  }));

  return {
    summary: { rating_avg: profile.rating_avg, rating_count: profile.rating_count, distribution },
    ...paged(items, total, pg),
  };

}