// import { GurujiProfile } from '../models/GurujiProfile.model.js';
// import { User } from '../models/User.model.js';
// import { ROLES } from '../config/constants.js';
// import { containsRx, exactRx } from '../utils/regex.js';

// export const populateUser = { path: 'user_id', select: 'full_name is_active', match: { is_active: true } };

// /** How MongoDB orders a page. "recommended" is the original order (featured first, then best rated). */
// export const SORTS = {
//   recommended: { is_featured: -1, rating_avg: -1, total_poojas_completed: -1, _id: 1 },
//   rating: { rating_avg: -1, rating_count: -1, is_featured: -1, _id: 1 },
//   experience: { experience_years: -1, rating_avg: -1, _id: 1 },
// };

// const FILTER_KEYS = ['q', 'language', 'min_rating', 'min_experience', 'max_fee', 'with_samagri', 'sort'];
// export const pickFilters = (o) => Object.fromEntries(FILTER_KEYS.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

// /** The fee a family compares: with or without samagri (default without) */
// export const feeOf = (offer, withSamagri) => (offer ? (withSamagri ? offer.fee_with_samagri : offer.fee_without_samagri) : Infinity);

// /** Drop Gurujis whose fee for this pooja is above max_fee */
// export const applyMaxFee = (offers, f) => (f.max_fee == null ? offers : offers.filter((o) => feeOf(o, f.with_samagri) <= f.max_fee));

// /**
//  * Filters on the Guruji profile itself: name / pathshala / specialization text, language, rating, experience.
//  * The text search uses $and so it never clashes with the $or that listingFilter() adds for trial / subscription.
//  */
// export async function extraProfileFilter(f) {
//   const out = {};
//   if (f.language) out.languages = exactRx(f.language);
//   if (f.min_rating != null) out.rating_avg = { $gte: f.min_rating };
//   if (f.min_experience != null) out.experience_years = { $gte: f.min_experience };
//   if (f.q) {
//     const rx = containsRx(f.q);
//     const nameIds = await User.distinct('_id', { role: ROLES.GURUJI, is_active: true, full_name: rx });
//     out.$and = [{ $or: [{ user_id: { $in: nameIds } }, { pathshala_name: rx }, { specializations: rx }] }];
//   }
//   return out;
// }

// /**
//  * One page of profiles, ordered by f.sort. MongoDB does the ordering, except for price: the fee lives in the
//  * Guruji's pooja offer (another collection), so matching ids are ordered here and only the page is loaded.
//  */
// export async function pageProfiles({ filter, f, pg, offerBy }) {
//   const byPrice = f.sort === 'price_low' || f.sort === 'price_high';
//   if (!byPrice) {
//     const [rows, total] = await Promise.all([
//       GurujiProfile.find(filter).sort(SORTS[f.sort] ?? SORTS.recommended).skip(pg.skip).limit(pg.limit).populate(populateUser).lean(),
//       GurujiProfile.countDocuments(filter),
//     ]);
//     return { rows: rows.filter((p) => p.user_id), total }; // inactive users are dropped by the populate match
//   }

//   const all = await GurujiProfile.find(filter).sort(SORTS.recommended).select('user_id').populate(populateUser).lean();
//   const ids = all.filter((p) => p.user_id).map((p) => p.user_id._id);
//   const dir = f.sort === 'price_low' ? 1 : -1;
//   ids.sort((a, b) => {

    
//     const fa = feeOf(offerBy.get(String(a)), f.with_samagri);
//     const fb = feeOf(offerBy.get(String(b)), f.with_samagri);
//     return fa === fb ? 0 : fa < fb ? -dir : dir; // equal fees keep the recommended order (sort is stable)
//   });
//   const pageIds = ids.slice(pg.skip, pg.skip + pg.limit);
//   const rows = await GurujiProfile.find({ user_id: { $in: pageIds } }).populate(populateUser).lean();
//   const byId = new Map(rows.map((p) => [String(p.user_id?._id), p]));
//   return { rows: pageIds.map((id) => byId.get(String(id))).filter(Boolean), total: ids.length };
// }

import { GurujiProfile } from '../models/GurujiProfile.model.js';
import { User } from '../models/User.model.js';
import { ROLES } from '../config/constants.js';
import { containsRx, exactRx } from '../utils/regex.js';

export const populateUser = { path: 'user_id', select: 'full_name full_name_mr is_active', match: { is_active: true } };

/** How MongoDB orders a page. "recommended" is the original order (featured first, then best rated). */
export const SORTS = {
  recommended: { is_featured: -1, rating_avg: -1, total_poojas_completed: -1, _id: 1 },
  rating: { rating_avg: -1, rating_count: -1, is_featured: -1, _id: 1 },
  experience: { experience_years: -1, rating_avg: -1, _id: 1 },
};

const FILTER_KEYS = ['q', 'language', 'min_rating', 'min_experience', 'max_fee', 'with_samagri', 'sort'];
export const pickFilters = (o) => Object.fromEntries(FILTER_KEYS.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

/** The fee a family compares: with or without samagri (default without) */
export const feeOf = (offer, withSamagri) => (offer ? (withSamagri ? offer.fee_with_samagri : offer.fee_without_samagri) : Infinity);

/** Drop Gurujis whose fee for this pooja is above max_fee */
export const applyMaxFee = (offers, f) => (f.max_fee == null ? offers : offers.filter((o) => feeOf(o, f.with_samagri) <= f.max_fee));

/**
 * Filters on the Guruji profile itself: name / pathshala / specialization text, language, rating, experience.
 * The text search uses $and so it never clashes with the $or that listingFilter() adds for trial / subscription.
 */
export async function extraProfileFilter(f) {
  const out = {};
  if (f.language) out.languages = exactRx(f.language);
  if (f.min_rating != null) out.rating_avg = { $gte: f.min_rating };
  if (f.min_experience != null) out.experience_years = { $gte: f.min_experience };
  if (f.q) {
    const rx = containsRx(f.q);
    const nameIds = await User.distinct('_id', { role: ROLES.GURUJI, is_active: true, full_name: rx });
    out.$and = [{ $or: [{ user_id: { $in: nameIds } }, { pathshala_name: rx }, { specializations: rx }] }];
  }
  return out;
}

/**
 * One page of profiles, ordered by f.sort. MongoDB does the ordering, except for price: the fee lives in the
 * Guruji's pooja offer (another collection), so matching ids are ordered here and only the page is loaded.
 */
export async function pageProfiles({ filter, f, pg, offerBy }) {
  const byPrice = f.sort === 'price_low' || f.sort === 'price_high';
  if (!byPrice) {
    const [rows, total] = await Promise.all([
      GurujiProfile.find(filter).sort(SORTS[f.sort] ?? SORTS.recommended).skip(pg.skip).limit(pg.limit).populate(populateUser).lean(),
      GurujiProfile.countDocuments(filter),
    ]);
    return { rows: rows.filter((p) => p.user_id), total }; // inactive users are dropped by the populate match
  }

  const all = await GurujiProfile.find(filter).sort(SORTS.recommended).select('user_id').populate(populateUser).lean();
  const ids = all.filter((p) => p.user_id).map((p) => p.user_id._id);
  const dir = f.sort === 'price_low' ? 1 : -1;
  ids.sort((a, b) => {

    
    const fa = feeOf(offerBy.get(String(a)), f.with_samagri);
    const fb = feeOf(offerBy.get(String(b)), f.with_samagri);
    return fa === fb ? 0 : fa < fb ? -dir : dir; // equal fees keep the recommended order (sort is stable)
  });
  const pageIds = ids.slice(pg.skip, pg.skip + pg.limit);
  const rows = await GurujiProfile.find({ user_id: { $in: pageIds } }).populate(populateUser).lean();
  const byId = new Map(rows.map((p) => [String(p.user_id?._id), p]));
  return { rows: pageIds.map((id) => byId.get(String(id))).filter(Boolean), total: ids.length };
}