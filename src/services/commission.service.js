import { Commission } from '../models/Commission.model.js';
import { User } from '../models/User.model.js';
import { ApiError } from '../utils/ApiError.js';
import { ROLES } from '../config/constants.js';

const pick = (b) =>
  Object.fromEntries(['name', 'type', 'value', 'is_default', 'is_active'].filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));

export const list = () => Commission.find().sort({ createdAt: -1 }).lean();

async function save(doc) {
  try {
    await doc.save();
  } catch (err) {
    if (err.code === 11000) throw ApiError.conflict('A commission with this name already exists');
    if (err.name === 'ValidationError') throw ApiError.badRequest(err.message);
    throw err;
  }
  if (doc.is_default) await Commission.updateMany({ _id: { $ne: doc._id } }, { is_default: false });
  return doc;
}

export const create = (body) => save(new Commission(pick(body)));

export async function update(id, body) {
  const doc = await Commission.findById(id);
  if (!doc) throw ApiError.notFound('Commission not found');
  doc.set(pick(body));
  return save(doc);
}

export async function remove(id) {
  const doc = await Commission.findByIdAndDelete(id);
  if (!doc) throw ApiError.notFound('Commission not found');
  await User.updateMany({ commission_id: id }, { commission_id: null });
  return { id };
}

export async function assign(gurujiId, commissionId) {
  if (commissionId && !(await Commission.exists({ _id: commissionId, is_active: true })))
    throw ApiError.badRequest('Commission not found or inactive');
  const res = await User.updateOne({ _id: gurujiId, role: ROLES.GURUJI }, { commission_id: commissionId || null });
  if (!res.matchedCount) throw ApiError.notFound('Guruji not found');
  return { guruji_id: gurujiId, commission_id: commissionId || null };
}

/** Guruji's own commission, else the default one, else null (then settings.convenience_fee applies). */
export async function resolveCommission(gurujiId, dakshina) {
  const user = await User.findById(gurujiId).select('commission_id').lean();
  const c =
    (user?.commission_id && (await Commission.findOne({ _id: user.commission_id, is_active: true }).lean())) ||
    (await Commission.findOne({ is_default: true, is_active: true }).lean());
  if (!c) return null;
  return { id: c._id, amount: Math.round(c.type === 'PERCENT' ? (dakshina * c.value) / 100 : c.value) };
}
