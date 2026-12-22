
// import { User } from '../models/User.model.js';
// import { GurujiProfile } from '../models/GurujiProfile.model.js';
// import { GurujiPooja } from '../models/GurujiPooja.model.js';
// import { Pooja } from '../models/Pooja.model.js';
// import { Locality } from '../models/Locality.model.js';
// import { AvailabilityBlock } from '../models/AvailabilityBlock.model.js';
// import { Booking } from '../models/Booking.model.js';
// import { ApiError } from '../utils/ApiError.js';
// import { KYC_STATUS, BLOCK_SLOTS } from '../config/constants.js';
// import { addDays, monthRange, todayIST } from '../utils/date.js';
// import { BOOKING_LIMITS } from '../config/constants.js';
// import { computeProfileCompletion } from './auth.service.js';
// import { getSettings } from './settings.service.js';
// import * as storage from './storage.service.js';

// /** Shape returned to the Guruji app / public */
// export const serializeProfile = (p) =>
//   p && {
//     photo_url: storage.photoUrl(p.photo),
//     bio: p.bio,
//     experience_years: p.experience_years,
//     pathshala_name: p.pathshala_name,
//     education: p.education,
//     languages: p.languages,
//     specializations: p.specializations,
//     service_locality_ids: p.service_locality_ids,
//   };

// async function refreshCompletionFlag(userId) {
//   const p = await GurujiProfile.findOne({ user_id: userId }).lean();
//   const complete = !!(p?.profile_saved_at && p?.kyc?.aadhaar_file);
//   await User.updateOne({ _id: userId }, { $set: { profile_completed: complete } });
// }

// export async function getMyGurujiState(userId) {
//   const [user, profile, poojaCount, settings] = await Promise.all([
//     User.findById(userId).lean(),
//     GurujiProfile.findOne({ user_id: userId }).lean(),
//     GurujiPooja.countDocuments({ guruji_id: userId, is_active: true }),
//     getSettings(),
//   ]);

//   return {
//     user: { id: user._id, phone: user.phone, full_name: user.full_name, pref_lang: user.pref_lang },
//     profile_completion: computeProfileCompletion(user),
//     steps: {
//       profile_saved: !!profile?.profile_saved_at,
//       kyc_uploaded: !!profile?.kyc?.aadhaar_file,
//       poojas_added: poojaCount > 0,
//     },
//     kyc_status: profile?.kyc_status ?? user.kyc_status ?? KYC_STATUS.PENDING,
//     kyc_rejection_reason: profile?.kyc?.rejection_reason ?? null,
//     profile: serializeProfile(profile),
//     stats: profile && {
//       rating_avg: profile.rating_avg,
//       rating_count: profile.rating_count,
//       total_poojas_completed: profile.total_poojas_completed,
//     },
//     listing: profile && {
//       trial_ends_at: profile.trial_ends_at,
//       subscription_expires_at: profile.subscription_expires_at,
//       is_featured: profile.is_featured,
//       subscription_required: settings.is_subscription_enabled,
//     },
//   };
// }

// export async function saveProfile(userId, body, photoFile) {
//   const existing = await GurujiProfile.findOne({ user_id: userId });
//   if (!existing?.photo && !photoFile) throw ApiError.badRequest('Profile photo is required');

//   const ids = [...new Set(body.service_locality_ids)];
//   const valid = await Locality.countDocuments({ _id: { $in: ids }, is_active: true });
//   if (valid !== ids.length) throw ApiError.badRequest('One or more service areas are invalid');

//   let newPhoto = null;
//   if (photoFile) newPhoto = await storage.savePhoto(photoFile);

//   const set = {
//     bio: { en: body.bio_en, mr: body.bio_mr },
//     experience_years: body.experience_years,
//     pathshala_name: body.pathshala_name,
//     education: body.education,
//     languages: [...new Set(body.languages)],
//     specializations: [...new Set(body.specializations)],
//     service_locality_ids: ids,
//     profile_saved_at: new Date(),
//   };
//   if (newPhoto) set.photo = newPhoto;

//   const profile = await GurujiProfile.findOneAndUpdate(
//     { user_id: userId },
//     { $set: set, $setOnInsert: { user_id: userId } },
//     { new: true, upsert: true, runValidators: true }
//   );
//   if (newPhoto && existing?.photo) await storage.removePhoto(existing.photo);

//   await User.updateOne({ _id: userId }, { $set: { full_name: body.full_name } });
//   await refreshCompletionFlag(userId);
//   return getMyGurujiState(userId).then((s) => ({ ...s, profile: serializeProfile(profile) }));
// }

// export async function submitKyc(userId, files) {
//   const aadhaar = files?.aadhaar?.[0];
//   if (!aadhaar) throw ApiError.badRequest('Aadhaar image is required');

//   const existing = await GurujiProfile.findOne({ user_id: userId });
//   if (existing?.kyc_status === KYC_STATUS.VERIFIED) {
//     throw ApiError.conflict('KYC is already verified');
//   }

//   const aadhaarName = await storage.saveKycFile(aadhaar);
//   const certNames = [];
//   for (const f of files.certificates || []) certNames.push(await storage.saveKycFile(f));

//   const set = {
//     kyc_status: KYC_STATUS.PENDING,
//     'kyc.aadhaar_file': aadhaarName,
//     'kyc.rejection_reason': null,
//     'kyc.submitted_at': new Date(),
//   };
//   if (certNames.length) set['kyc.certificate_files'] = certNames;

//   await GurujiProfile.findOneAndUpdate(
//     { user_id: userId },
//     { $set: set, $setOnInsert: { user_id: userId } },
//     { upsert: true, new: true }
//   );

//   // clean up the replaced files
//   if (existing?.kyc?.aadhaar_file) await storage.removeKycFile(existing.kyc.aadhaar_file);
//   if (certNames.length) for (const old of existing?.kyc?.certificate_files || []) await storage.removeKycFile(old);

//   await User.updateOne({ _id: userId }, { $set: { kyc_status: KYC_STATUS.PENDING } });
//   await refreshCompletionFlag(userId);
//   return getMyGurujiState(userId);
// }

// // ---------------- poojas offered ----------------
// export async function listMyPoojas(userId) {
//   const rows = await GurujiPooja.find({ guruji_id: userId }).populate('pooja_id', 'name category icon_url is_active is_custom').lean();
//   return rows
//     .filter((r) => r.pooja_id)
//     .map((r) => ({
//       pooja_id: r.pooja_id._id,
//       name: r.pooja_id.name,
//       category: r.pooja_id.category,
//       icon_url: r.pooja_id.icon_url,
//       is_custom: !!r.pooja_id.is_custom,
//       fee_without_samagri: r.fee_without_samagri,
//       fee_with_samagri: r.fee_with_samagri,
//       duration_min: r.duration_min,
//       is_active: r.is_active && r.pooja_id.is_active,
//     }));
// }

// export async function upsertMyPooja(userId, poojaId, body) {
//   const pooja = await Pooja.findOne({ _id: poojaId, is_active: true }).lean();
//   if (!pooja) throw ApiError.notFound('Pooja not found');
//   // a custom pooja belongs to the Guruji who created it
//   if (pooja.is_custom && String(pooja.created_by) !== String(userId)) throw ApiError.notFound('Pooja not found');

//   const existing = await GurujiPooja.findOne({ guruji_id: userId, pooja_id: poojaId });
//   const merged = {
//     fee_without_samagri: body.fee_without_samagri ?? existing?.fee_without_samagri,
//     fee_with_samagri: body.fee_with_samagri ?? existing?.fee_with_samagri,
//     duration_min: body.duration_min ?? existing?.duration_min ?? 60,
//     is_active: body.is_active ?? existing?.is_active ?? true,
//   };

//   if (merged.fee_without_samagri == null || merged.fee_with_samagri == null)
//     throw ApiError.badRequest('Both fees are required when adding a pooja');
//   if (merged.fee_with_samagri < merged.fee_without_samagri)
//     throw ApiError.badRequest('Fee with samagri cannot be lower than fee without samagri');

//   const settings = await getSettings();
//   if (merged.fee_without_samagri < settings.advance_token)
//     throw ApiError.badRequest(`Fee must be at least ₹${settings.advance_token} (the advance token)`);

//   const doc = await GurujiPooja.findOneAndUpdate(
//     { guruji_id: userId, pooja_id: poojaId },
//     { $set: merged },
//     { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
//   );
//   return { pooja_id: poojaId, name: pooja.name, ...pickFees(doc) };
// }

// const MAX_CUSTOM_POOJAS = 20;

// /** Guruji adds his own pooja (not in the admin list) together with its fees. */
// export async function createCustomPooja(userId, body) {
//   const { name_en, name_mr, category, samagri_items, fee_without_samagri, fee_with_samagri, duration_min } = body;

//   if (fee_with_samagri < fee_without_samagri)
//     throw ApiError.badRequest('Fee with samagri cannot be lower than fee without samagri');
//   const settings = await getSettings();
//   if (fee_without_samagri < settings.advance_token)
//     throw ApiError.badRequest(`Fee must be at least ₹${settings.advance_token} (the advance token)`);

//   // already in the admin list? then he should add that one instead
//   const escaped = name_en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
//   const inCatalog = await Pooja.exists({ is_custom: { $ne: true }, 'name.en': new RegExp(`^${escaped}$`, 'i') });
//   if (inCatalog) throw ApiError.conflict('This pooja is already in the pooja list. Add it from the list instead');

//   const count = await Pooja.countDocuments({ created_by: userId, is_custom: true });
//   if (count >= MAX_CUSTOM_POOJAS) throw ApiError.badRequest(`You can add up to ${MAX_CUSTOM_POOJAS} custom poojas`);

//   let pooja;
//   try {
//     pooja = await Pooja.create({
//       name: { en: name_en, mr: name_mr || '' },
//       category: category || 'Custom',
//       samagri_items: (samagri_items || []).map((s) => ({ name: { en: s.name, mr: '' }, qty: s.qty || '' })),
//       is_custom: true,
//       created_by: userId,
//     });
//   } catch (err) {
//     if (err.code === 11000) throw ApiError.conflict('You have already added a pooja with this name');
//     throw err;
//   }

//   try {
//     const doc = await GurujiPooja.create({
//       guruji_id: userId,
//       pooja_id: pooja._id,
//       fee_without_samagri,
//       fee_with_samagri,
//       duration_min: duration_min ?? 60,
//     });
//     return { pooja_id: pooja._id, name: pooja.name, category: pooja.category, is_custom: true, ...pickFees(doc) };
//   } catch (err) {
//     await Pooja.deleteOne({ _id: pooja._id }); // do not leave a pooja without fees
//     throw err;
//   }
// }

// /** Remove a custom pooja. If it already has bookings it is only hidden (is_active=false) so old bookings stay intact. */
// export async function deleteCustomPooja(userId, poojaId) {
//   const pooja = await Pooja.findOne({ _id: poojaId, is_custom: true, created_by: userId });
//   if (!pooja) throw ApiError.notFound('Custom pooja not found');

//   const used = await Booking.exists({ pooja_id: poojaId });
//   if (used) {
//     await Promise.all([
//       Pooja.updateOne({ _id: poojaId }, { $set: { is_active: false } }),
//       GurujiPooja.updateOne({ guruji_id: userId, pooja_id: poojaId }, { $set: { is_active: false } }),
//     ]);
//     return { deleted: false, hidden: true };
//   }
//   await Promise.all([Pooja.deleteOne({ _id: poojaId }), GurujiPooja.deleteOne({ guruji_id: userId, pooja_id: poojaId })]);
//   return { deleted: true, hidden: false };
// }

// const pickFees = (d) => ({
//   fee_without_samagri: d.fee_without_samagri,
//   fee_with_samagri: d.fee_with_samagri,
//   duration_min: d.duration_min,
//   is_active: d.is_active,
// });

// // ---------------- calendar ----------------
// export async function getAvailability(userId, month) {
//   const { start, endExclusive } = monthRange(month);
//   const dateRange = { $gte: start, $lt: endExclusive };
//   const [blocks, bookings] = await Promise.all([
//     AvailabilityBlock.find({ guruji_id: userId, date: dateRange }).sort({ date: 1 }).lean(),
//     Booking.find({ guruji_id: userId, date: dateRange, slot_active: true })
//       .select('date slot status')
//       .sort({ date: 1 })
//       .lean(),
//   ]);
//   return {
//     month,
//     blocks: blocks.map((b) => ({ id: b._id, date: b.date, slot: b.slot })),
//     booked: bookings.map((b) => ({ booking_id: b._id, date: b.date, slot: b.slot, status: b.status })),
//   };
// }

// export async function addBlock(userId, { date, slot }) {
//   const today = todayIST();
//   if (date < today) throw ApiError.badRequest('Cannot block a past date');
//   if (date > addDays(today, BOOKING_LIMITS.MAX_DAYS_AHEAD)) throw ApiError.badRequest('Date is too far ahead');

//   const clash =
//     slot === BLOCK_SLOTS.FULL
//       ? { guruji_id: userId, date, slot_active: true }
//       : { guruji_id: userId, date, slot, slot_active: true };
//   if (await Booking.exists(clash))
//     throw ApiError.conflict('You already have a booking in this slot. Cancel it first or choose another slot');

//   const block = await AvailabilityBlock.findOneAndUpdate(
//     { guruji_id: userId, date, slot },
//     { $setOnInsert: { guruji_id: userId, date, slot } },
//     { upsert: true, new: true }
//   );
//   return { id: block._id, date: block.date, slot: block.slot };
// }

// export async function removeBlock(userId, blockId) {
//   const res = await AvailabilityBlock.deleteOne({ _id: blockId, guruji_id: userId });
//   if (!res.deletedCount) throw ApiError.notFound('Block not found');
// }


import { User } from '../models/User.model.js';
import { GurujiProfile } from '../models/GurujiProfile.model.js';
import { GurujiPooja } from '../models/GurujiPooja.model.js';
import { Pooja } from '../models/Pooja.model.js';
import { Locality } from '../models/Locality.model.js';
import { AvailabilityBlock } from '../models/AvailabilityBlock.model.js';
import { Booking } from '../models/Booking.model.js';
import { ApiError } from '../utils/ApiError.js';
import { KYC_STATUS, BLOCK_SLOTS, ROLES } from '../config/constants.js';
import { notify } from './notification.service.js';
import { addDays, monthRange, todayIST } from '../utils/date.js';
import { BOOKING_LIMITS } from '../config/constants.js';
import { computeProfileCompletion } from './auth.service.js';
import { getSettings } from './settings.service.js';
import * as storage from './storage.service.js';

/** Shape returned to the Guruji app / public */
export const serializeProfile = (p) =>
  p && {
    photo_url: storage.photoUrl(p.photo),
    bio: p.bio,
    experience_years: p.experience_years,
    pathshala_name: p.pathshala_name,
    education: p.education,
    languages: p.languages,
    specializations: p.specializations,
    service_locality_ids: p.service_locality_ids,
  };

async function refreshCompletionFlag(userId) {
  const p = await GurujiProfile.findOne({ user_id: userId }).lean();
  const complete = !!(p?.profile_saved_at && p?.kyc?.aadhaar_file);
  await User.updateOne({ _id: userId }, { $set: { profile_completed: complete } });
}

export async function getMyGurujiState(userId) {
  const [user, profile, poojaCount, settings] = await Promise.all([
    User.findById(userId).lean(),
    GurujiProfile.findOne({ user_id: userId }).lean(),
    GurujiPooja.countDocuments({ guruji_id: userId, is_active: true }),
    getSettings(),
  ]);

  return {
    user: { id: user._id, phone: user.phone, full_name: user.full_name, full_name_mr: user.full_name_mr, pref_lang: user.pref_lang },
    profile_completion: computeProfileCompletion(user),
    steps: {
      profile_saved: !!profile?.profile_saved_at,
      kyc_uploaded: !!profile?.kyc?.aadhaar_file,
      poojas_added: poojaCount > 0,
    },
    kyc_status: profile?.kyc_status ?? user.kyc_status ?? KYC_STATUS.PENDING,
    kyc_rejection_reason: profile?.kyc?.rejection_reason ?? null,
    profile: serializeProfile(profile),
    stats: profile && {
      rating_avg: profile.rating_avg,
      rating_count: profile.rating_count,
      total_poojas_completed: profile.total_poojas_completed,
    },
    listing: profile && {
      trial_ends_at: profile.trial_ends_at,
      subscription_expires_at: profile.subscription_expires_at,
      is_featured: profile.is_featured,
      subscription_required: settings.is_subscription_enabled,
    },
  };
}

export async function saveProfile(userId, body, photoFile) {
  const existing = await GurujiProfile.findOne({ user_id: userId });
  if (!existing?.photo && !photoFile) throw ApiError.badRequest('Profile photo is required');

  const ids = [...new Set(body.service_locality_ids)];
  const valid = await Locality.countDocuments({ _id: { $in: ids }, is_active: true });
  if (valid !== ids.length) throw ApiError.badRequest('One or more service areas are invalid');

  let newPhoto = null;
  if (photoFile) newPhoto = await storage.savePhoto(photoFile);

  const set = {
    bio: { en: body.bio_en, mr: body.bio_mr },
    experience_years: body.experience_years,
    pathshala_name: body.pathshala_name,
    education: body.education,
    languages: [...new Set(body.languages)],
    specializations: [...new Set(body.specializations)],
    service_locality_ids: ids,
    profile_saved_at: new Date(),
  };
  if (newPhoto) set.photo = newPhoto;

  const profile = await GurujiProfile.findOneAndUpdate(
    { user_id: userId },
    { $set: set, $setOnInsert: { user_id: userId } },
    { new: true, upsert: true, runValidators: true }
  );
  if (newPhoto && existing?.photo) await storage.removePhoto(existing.photo);

  await User.updateOne(
    { _id: userId },
    { $set: { full_name: body.full_name, ...(body.full_name_mr !== undefined && { full_name_mr: body.full_name_mr }) } }
  );
  await refreshCompletionFlag(userId);
  return getMyGurujiState(userId).then((s) => ({ ...s, profile: serializeProfile(profile) }));
}

/** Tell every active admin that a Guruji is waiting in the KYC approval queue. Never breaks the upload. */
async function notifyAdminsKycSubmitted(userId) {
  try {
    const [guruji, admins] = await Promise.all([
      User.findById(userId).select('full_name phone').lean(),
      User.find({ role: ROLES.ADMIN, is_active: true }).select('_id').lean(),
    ]);
    const who = guruji?.full_name || guruji?.phone || 'A Guruji';
    await Promise.all(
      admins.map((a) =>
        notify(a._id, {
          title: 'New KYC submitted',
          body: `${who} uploaded KYC documents and is waiting for your approval`,
          data: { type: 'KYC_SUBMITTED', guruji_id: String(userId) },
        })
      )
    );
  } catch (err) {
    console.error('admin KYC notification failed', err.message);
  }
}

export async function submitKyc(userId, files) {
  const aadhaar = files?.aadhaar?.[0];
  if (!aadhaar) throw ApiError.badRequest('Aadhaar image is required');

  const existing = await GurujiProfile.findOne({ user_id: userId });
  if (existing?.kyc_status === KYC_STATUS.VERIFIED) {
    throw ApiError.conflict('KYC is already verified');
  }

  const aadhaarName = await storage.saveKycFile(aadhaar);
  const certNames = [];
  for (const f of files.certificates || []) certNames.push(await storage.saveKycFile(f));

  const set = {
    kyc_status: KYC_STATUS.PENDING,
    'kyc.aadhaar_file': aadhaarName,
    'kyc.rejection_reason': null,
    'kyc.submitted_at': new Date(),
  };
  if (certNames.length) set['kyc.certificate_files'] = certNames;

  await GurujiProfile.findOneAndUpdate(
    { user_id: userId },
    { $set: set, $setOnInsert: { user_id: userId } },
    { upsert: true, new: true }
  );

  // clean up the replaced files
  if (existing?.kyc?.aadhaar_file) await storage.removeKycFile(existing.kyc.aadhaar_file);
  if (certNames.length) for (const old of existing?.kyc?.certificate_files || []) await storage.removeKycFile(old);

  await User.updateOne({ _id: userId }, { $set: { kyc_status: KYC_STATUS.PENDING } });
  await refreshCompletionFlag(userId);
  await notifyAdminsKycSubmitted(userId);
  return getMyGurujiState(userId);
}

// ---------------- poojas offered ----------------
export async function listMyPoojas(userId) {
  const rows = await GurujiPooja.find({ guruji_id: userId }).populate('pooja_id', 'name category icon_url is_active is_custom').lean();
  return rows
    .filter((r) => r.pooja_id)
    .map((r) => ({
      pooja_id: r.pooja_id._id,
      name: r.pooja_id.name,
      category: r.pooja_id.category,
      icon_url: r.pooja_id.icon_url,
      is_custom: !!r.pooja_id.is_custom,
      fee_without_samagri: r.fee_without_samagri,
      fee_with_samagri: r.fee_with_samagri,
      duration_min: r.duration_min,
      is_active: r.is_active && r.pooja_id.is_active,
    }));
}

export async function upsertMyPooja(userId, poojaId, body) {
  const pooja = await Pooja.findOne({ _id: poojaId, is_active: true }).lean();
  if (!pooja) throw ApiError.notFound('Pooja not found');
  // a custom pooja belongs to the Guruji who created it
  if (pooja.is_custom && String(pooja.created_by) !== String(userId)) throw ApiError.notFound('Pooja not found');

  const existing = await GurujiPooja.findOne({ guruji_id: userId, pooja_id: poojaId });
  const merged = {
    fee_without_samagri: body.fee_without_samagri ?? existing?.fee_without_samagri,
    fee_with_samagri: body.fee_with_samagri ?? existing?.fee_with_samagri,
    duration_min: body.duration_min ?? existing?.duration_min ?? 60,
    is_active: body.is_active ?? existing?.is_active ?? true,
  };

  if (merged.fee_without_samagri == null || merged.fee_with_samagri == null)
    throw ApiError.badRequest('Both fees are required when adding a pooja');
  if (merged.fee_with_samagri < merged.fee_without_samagri)
    throw ApiError.badRequest('Fee with samagri cannot be lower than fee without samagri');

  const settings = await getSettings();
  if (merged.fee_without_samagri < settings.advance_token)
    throw ApiError.badRequest(`Fee must be at least ₹${settings.advance_token} (the advance token)`);

  const doc = await GurujiPooja.findOneAndUpdate(
    { guruji_id: userId, pooja_id: poojaId },
    { $set: merged },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
  return { pooja_id: poojaId, name: pooja.name, ...pickFees(doc) };
}

const MAX_CUSTOM_POOJAS = 20;

/** Guruji adds his own pooja (not in the admin list) together with its fees. */
export async function createCustomPooja(userId, body) {
  const { name_en, name_mr, category, samagri_items, fee_without_samagri, fee_with_samagri, duration_min } = body;

  if (fee_with_samagri < fee_without_samagri)
    throw ApiError.badRequest('Fee with samagri cannot be lower than fee without samagri');
  const settings = await getSettings();
  if (fee_without_samagri < settings.advance_token)
    throw ApiError.badRequest(`Fee must be at least ₹${settings.advance_token} (the advance token)`);

  // already in the admin list? then he should add that one instead
  const escaped = name_en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const inCatalog = await Pooja.exists({ is_custom: { $ne: true }, 'name.en': new RegExp(`^${escaped}$`, 'i') });
  if (inCatalog) throw ApiError.conflict('This pooja is already in the pooja list. Add it from the list instead');

  const count = await Pooja.countDocuments({ created_by: userId, is_custom: true });
  if (count >= MAX_CUSTOM_POOJAS) throw ApiError.badRequest(`You can add up to ${MAX_CUSTOM_POOJAS} custom poojas`);

  let pooja;
  try {
    pooja = await Pooja.create({
      name: { en: name_en, mr: name_mr || '' },
      category: category || 'Custom',
      samagri_items: (samagri_items || []).map((s) => ({ name: { en: s.name, mr: '' }, qty: s.qty || '' })),
      is_custom: true,
      created_by: userId,
    });
  } catch (err) {
    if (err.code === 11000) throw ApiError.conflict('You have already added a pooja with this name');
    throw err;
  }

  try {
    const doc = await GurujiPooja.create({
      guruji_id: userId,
      pooja_id: pooja._id,
      fee_without_samagri,
      fee_with_samagri,
      duration_min: duration_min ?? 60,
    });
    return { pooja_id: pooja._id, name: pooja.name, category: pooja.category, is_custom: true, ...pickFees(doc) };
  } catch (err) {
    await Pooja.deleteOne({ _id: pooja._id }); // do not leave a pooja without fees
    throw err;
  }
}

/** Remove a custom pooja. If it already has bookings it is only hidden (is_active=false) so old bookings stay intact. */
export async function deleteCustomPooja(userId, poojaId) {
  const pooja = await Pooja.findOne({ _id: poojaId, is_custom: true, created_by: userId });
  if (!pooja) throw ApiError.notFound('Custom pooja not found');

  const used = await Booking.exists({ pooja_id: poojaId });
  if (used) {
    await Promise.all([
      Pooja.updateOne({ _id: poojaId }, { $set: { is_active: false } }),
      GurujiPooja.updateOne({ guruji_id: userId, pooja_id: poojaId }, { $set: { is_active: false } }),
    ]);
    return { deleted: false, hidden: true };
  }
  await Promise.all([Pooja.deleteOne({ _id: poojaId }), GurujiPooja.deleteOne({ guruji_id: userId, pooja_id: poojaId })]);
  return { deleted: true, hidden: false };
}

const pickFees = (d) => ({
  fee_without_samagri: d.fee_without_samagri,
  fee_with_samagri: d.fee_with_samagri,
  duration_min: d.duration_min,
  is_active: d.is_active,
});

// ---------------- calendar ----------------
export async function getAvailability(userId, month) {
  const { start, endExclusive } = monthRange(month);
  const dateRange = { $gte: start, $lt: endExclusive };
  const [blocks, bookings] = await Promise.all([
    AvailabilityBlock.find({ guruji_id: userId, date: dateRange }).sort({ date: 1 }).lean(),
    Booking.find({ guruji_id: userId, date: dateRange, slot_active: true })
      .select('date slot status')
      .sort({ date: 1 })
      .lean(),
  ]);
  return {
    month,
    blocks: blocks.map((b) => ({ id: b._id, date: b.date, slot: b.slot })),
    booked: bookings.map((b) => ({ booking_id: b._id, date: b.date, slot: b.slot, status: b.status })),
  };
}

export async function addBlock(userId, { date, slot }) {
  const today = todayIST();
  if (date < today) throw ApiError.badRequest('Cannot block a past date');
  if (date > addDays(today, BOOKING_LIMITS.MAX_DAYS_AHEAD)) throw ApiError.badRequest('Date is too far ahead');

  const clash =
    slot === BLOCK_SLOTS.FULL
      ? { guruji_id: userId, date, slot_active: true }
      : { guruji_id: userId, date, slot, slot_active: true };
  if (await Booking.exists(clash))
    throw ApiError.conflict('You already have a booking in this slot. Cancel it first or choose another slot');

  const block = await AvailabilityBlock.findOneAndUpdate(
    { guruji_id: userId, date, slot },
    { $setOnInsert: { guruji_id: userId, date, slot } },
    { upsert: true, new: true }
  );
  return { id: block._id, date: block.date, slot: block.slot };
}

export async function removeBlock(userId, blockId) {
  const res = await AvailabilityBlock.deleteOne({ _id: blockId, guruji_id: userId });
  if (!res.deletedCount) throw ApiError.notFound('Block not found');
}