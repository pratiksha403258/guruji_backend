import { Pooja } from '../models/Pooja.model.js';
import { Locality } from '../models/Locality.model.js';
import { ApiError } from '../utils/ApiError.js';

export const listLocalities = () => Locality.find({ is_active: true }).sort({ 'name.en': 1 }).lean();
export const listPoojas = () => Pooja.find({ is_active: true }).sort({ 'name.en': 1 }).lean();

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
