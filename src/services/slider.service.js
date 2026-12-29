import sharp from 'sharp';
import { Slider, PLACEMENTS } from '../models/Slider.model.js';
import { ApiError } from '../utils/ApiError.js';
import * as storage from './storage.service.js';

// const view = (s) => ({ ...s, image_url: storage.photoUrl(s.image), ratio: PLACEMENTS[s.placement].label });
const view = (s) => ({ ...s, image_url: storage.photoUrl(s.image) });
export async function list({ placement } = {}, { publicOnly = true } = {}) {
  const filter = { ...(placement && { placement }), ...(publicOnly && { is_active: true }) };
  const rows = await Slider.find(filter).sort({ placement: 1, sort_order: 1 }).lean();
  return rows.map(view);
}

async function assertRoom(placement, ignoreId) {
  const count = await Slider.countDocuments({ placement, is_active: true, ...(ignoreId && { _id: { $ne: ignoreId } }) });
  const { max } = PLACEMENTS[placement];
  if (count >= max) throw ApiError.badRequest(`${placement} allows only ${max} active slides`);
}

export async function create(body, file) {
  const rule = PLACEMENTS[body.placement];
  if (!rule) throw ApiError.badRequest(`placement must be one of ${Object.keys(PLACEMENTS).join(', ')}`);
  if (!file) throw ApiError.badRequest('Image is required');
  const { width, height } = await sharp(file.buffer ?? file.path).metadata();
  if (Math.abs(width / height - rule.ratio) / rule.ratio > 0.02)
    throw ApiError.badRequest(`Image must be ${rule.label}, got ${width}x${height}`);
  await assertRoom(body.placement);
  const image = await storage.savePhoto(file);
  const doc = await Slider.create({ placement: body.placement, title: body.title, link: body.link, sort_order: body.sort_order, image });
  return view(doc.toObject());
}

export async function update(id, body, file) {
  const doc = await Slider.findById(id);
  if (!doc) throw ApiError.notFound('Slider not found');

  for (const k of ['title', 'link', 'sort_order', 'is_active']) if (body[k] !== undefined) doc[k] = body[k];
  if (doc.isModified('is_active') && doc.is_active) await assertRoom(doc.placement, doc._id);

  const oldImage = doc.image;
  if (file) {
    const rule = PLACEMENTS[doc.placement];
    const { width, height } = await sharp(file.buffer).metadata();
    if (Math.abs(width / height - rule.ratio) / rule.ratio > 0.02)
      throw ApiError.badRequest(`Image must be ${rule.label}, got ${width}x${height}`);
    doc.image = await storage.savePhoto(file);
  }

  await doc.save();
  if (file) await storage.removePhoto(oldImage);
  return view(doc.toObject());
}

export async function remove(id) {
  const doc = await Slider.findByIdAndDelete(id);
  if (!doc) throw ApiError.notFound('Slider not found');
  await storage.removePhoto(doc.image);
  return { id };
}
