
// import { Pooja } from '../models/Pooja.model.js';
// import { Locality } from '../models/Locality.model.js';
// import { ApiError } from '../utils/ApiError.js';
// import { containsRx, exactRx, prefixRx } from '../utils/regex.js';

// /** ?q= matches the name (English or Marathi) or the pincode; ?pincode= matches the start of the pincode */
// export function listLocalities({ q, pincode } = {}) {
//   const filter = { is_active: true };
//   if (q) {
//     const rx = containsRx(q);
//     filter.$or = [{ 'name.en': rx }, { 'name.mr': rx }, { pincode: rx }];
//   }
//   if (pincode) filter.pincode = prefixRx(pincode);
//   return Locality.find(filter).sort({ 'name.en': 1 }).lean();
// }

// /** ?q= matches the name (English or Marathi) or the category; ?category= is an exact (case-insensitive) category */
// export function listPoojas({ q, category } = {}) {
//   const filter = { is_active: true };
//   if (q) {
//     const rx = containsRx(q);
//     filter.$or = [{ 'name.en': rx }, { 'name.mr': rx }, { category: rx }];
//   }
//   if (category) filter.category = exactRx(category);
//   return Pooja.find(filter).sort({ 'name.en': 1 }).lean();
// }


// // ---- admin ----
// // { name: { mr: 'x' } } must not wipe name.en, so nested name is turned into 'name.mr'
// const flattenName = (patch) => {
//   const { name, ...rest } = patch;
//   const out = { ...rest };
//   if (name) for (const [k, v] of Object.entries(name)) out[`name.${k}`] = v;
//   return out;
// };

// const dupGuard = async (fn) => {
//   try {
//     return await fn();
//   } catch (err) {
//     if (err.code === 11000) throw ApiError.conflict('An entry with this name already exists');
//     throw err;
//   }
// };

// export const createPooja = (data) => dupGuard(() => Pooja.create(data));
// export const updatePooja = async (id, patch) => {
//   const doc = await dupGuard(() => Pooja.findByIdAndUpdate(id, { $set: flattenName(patch) }, { new: true, runValidators: true }));
//   if (!doc) throw ApiError.notFound('Pooja not found');
//   return doc;
// };

// export const createLocality = (data) => dupGuard(() => Locality.create(data));
// export const updateLocality = async (id, patch) => {
//   const doc = await dupGuard(() =>
//     Locality.findByIdAndUpdate(id, { $set: flattenName(patch) }, { new: true, runValidators: true })
//   );
//   if (!doc) throw ApiError.notFound('Locality not found');
//   return doc;
// };


import { Pooja } from '../models/Pooja.model.js';
import { Locality } from '../models/Locality.model.js';
import { ApiError } from '../utils/ApiError.js';
import { containsRx, exactRx, prefixRx } from '../utils/regex.js';

/** ?q= matches the name (English or Marathi) or the pincode; ?pincode= matches the start of the pincode */
export function listLocalities({ q, pincode } = {}) {
  const filter = { is_active: true };
  if (q) {
    const rx = containsRx(q);
    filter.$or = [{ 'name.en': rx }, { 'name.mr': rx }, { pincode: rx }];
  }
  if (pincode) filter.pincode = prefixRx(pincode);
  return Locality.find(filter).sort({ 'name.en': 1 }).lean();
}

/** ?q= matches the name (English or Marathi) or the category; ?category= is an exact (case-insensitive) category */
export function listPoojas({ q, category } = {}) {
  const filter = { is_active: true, is_custom: { $ne: true } }; // a Guruji's custom pooja is never in the public list
  if (q) {
    const rx = containsRx(q);
    filter.$or = [{ 'name.en': rx }, { 'name.mr': rx }, { category: rx }];
  }
  if (category) filter.category = exactRx(category);
  return Pooja.find(filter).sort({ 'name.en': 1 }).lean();
}


// ---- admin ----
// { name: { mr: 'x' } } must not wipe name.en, so nested name is turned into 'name.mr'
const flattenName = (patch) => {
  const { name, ...rest } = patch;
  const out = { ...rest };
  if (name) for (const [k, v] of Object.entries(name)) out[`name.${k}`] = v;
  return out;
};

const dupGuard = async (fn) => {
  try {
    return await fn();
  } catch (err) {
    if (err.code === 11000) throw ApiError.conflict('An entry with this name already exists');
    throw err;
  }
};

export const createPooja = (data) => dupGuard(() => Pooja.create(data));
export const updatePooja = async (id, patch) => {
  const doc = await dupGuard(() => Pooja.findByIdAndUpdate(id, { $set: flattenName(patch) }, { new: true, runValidators: true }));
  if (!doc) throw ApiError.notFound('Pooja not found');
  return doc;
};

export const createLocality = (data) => dupGuard(() => Locality.create(data));
export const updateLocality = async (id, patch) => {
  const doc = await dupGuard(() =>
    Locality.findByIdAndUpdate(id, { $set: flattenName(patch) }, { new: true, runValidators: true })
  );
  if (!doc) throw ApiError.notFound('Locality not found');
  return doc;
};