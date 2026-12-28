import { User } from '../models/User.model.js';
import { GurujiProfile } from '../models/GurujiProfile.model.js';
import { GurujiPooja } from '../models/GurujiPooja.model.js';
import { Pooja } from '../models/Pooja.model.js';
import { Booking } from '../models/Booking.model.js';
import { AvailabilityBlock } from '../models/AvailabilityBlock.model.js';
import { Notification } from '../models/Notification.model.js';
import { ApiError } from '../utils/ApiError.js';
import { ROLES, KYC_STATUS, BLOCK_SLOTS, BOOKING_STATUS as S, BOOKING_LIMITS } from '../config/constants.js';
import { addDays, monthRange, todayIST } from '../utils/date.js';
import { containsRx } from '../utils/regex.js';
import { getPagination, paged } from '../utils/pagination.js';
import { getSettings, listingFilter } from './settings.service.js';
import * as admin from './admin.service.js';
import * as guruji from './guruji.service.js';
import * as storage from './storage.service.js';

// ---------------- admin ----------------
export async function listClients({ q, ...rest } = {}) {
  const pg = getPagination(rest);
  const filter = { role: ROLES.USER };
  if (q) filter.$or = [{ full_name: containsRx(q) }, { phone: containsRx(q) }];
  const [rows, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).lean(),
    User.countDocuments(filter),
  ]);
  const counts = await Booking.aggregate([
    { $match: { user_id: { $in: rows.map((u) => u._id) } } },
    { $group: { _id: '$user_id', n: { $sum: 1 } } },
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  return paged(
    rows.map((u) => ({
      id: u._id, full_name: u.full_name, phone: u.phone, is_active: u.is_active,
      registered_at: u.createdAt, total_bookings: byId.get(String(u._id)) ?? 0,
    })),
    total,
    pg
  );
}

export async function getClient(id) {
  const u = await User.findOne({ _id: id, role: ROLES.USER }).select('full_name phone is_active createdAt last_login_at').lean();
  if (!u) throw ApiError.notFound('Client not found');
  const bookings = await Booking.find({ user_id: id })
    .sort({ createdAt: -1 })
    .limit(100)
    .select('date slot time status price_snapshot payment.method payment.status pooja_id guruji_id address')
    .populate('pooja_id', 'name')
    .populate('guruji_id', 'full_name phone')
    .lean();
  return { ...u, bookings };
}

/** Pass a query for a paginated result; call with nothing (overview) to get the full list. */
export async function listAdminPoojas(query) {
  const pg = query && getPagination(query);
  const find = Pooja.find().sort({ 'name.en': 1, _id: 1 });
  if (pg) find.skip(pg.skip).limit(pg.limit);

  const [poojas, total] = await Promise.all([find.lean(), pg ? Pooja.countDocuments() : null]);
  const ids = poojas.map((p) => p._id);

  const [offers, used] = await Promise.all([
    GurujiPooja.aggregate([{ $match: { pooja_id: { $in: ids }, is_active: true } }, { $group: { _id: '$pooja_id', n: { $sum: 1 } } }]),
    Booking.aggregate([{ $match: { pooja_id: { $in: ids } } }, { $group: { _id: '$pooja_id', n: { $sum: 1 } } }]),
  ]);
  const map = (rows) => new Map(rows.map((r) => [String(r._id), r.n]));
  const o = map(offers);
  const b = map(used);
  const items = poojas.map((p) => ({ ...p, guruji_count: o.get(String(p._id)) ?? 0, booking_count: b.get(String(p._id)) ?? 0 }));

  return pg ? paged(items, total, pg) : items;
}

export async function overview() {
  const [summary, gurujis, clients, poojas, recent] = await Promise.all([
    admin.dashboard(),
    admin.listGurujis({}),
    listClients(),
    listAdminPoojas(),
    admin.listBookings({}),
  ]);
  return { summary, gurujis, clients, poojas, recent_bookings: recent };
}

// ---------------- app search ----------------
export async function globalSearch({ q } = {}) {
  const text = String(q ?? '').trim();
  if (text.length < 2) return { poojas: [], gurujis: [] };
  const rx = containsRx(text);
  const [settings, poojas, named] = await Promise.all([
    getSettings(),
    Pooja.find({ is_active: true, $or: [{ 'name.en': rx }, { 'name.mr': rx }, { category: rx }] }).limit(20).lean(),
    User.find({ role: ROLES.GURUJI, is_active: true, $or: [{ full_name: rx }, { full_name_mr: rx }] }).select('_id').limit(50).lean(),
  ]);
  const offers = await GurujiPooja.find({ pooja_id: { $in: poojas.map((p) => p._id) }, is_active: true }).select('guruji_id').lean();
  const profiles = await GurujiProfile.find({
    user_id: { $in: [...named.map((u) => u._id), ...offers.map((o) => o.guruji_id)] },
    kyc_status: KYC_STATUS.VERIFIED,
    ...listingFilter(settings),
  })
    .sort({ is_featured: -1, rating_avg: -1 })
    .limit(30)
    .populate('user_id', 'full_name full_name_mr is_active')
    .lean();
  return {
    poojas: poojas.filter((p) => !p.is_custom).map((p) => ({ id: p._id, name: p.name, category: p.category, icon_url: p.icon_url })),
    gurujis: profiles
      .filter((p) => p.user_id?.is_active)
      .map((p) => ({
        id: p.user_id._id, full_name: p.user_id.full_name, full_name_mr: p.user_id.full_name_mr,
        photo_url: storage.photoUrl(p.photo), rating_avg: p.rating_avg, rating_count: p.rating_count,
        experience_years: p.experience_years, is_featured: p.is_featured,
      })),
  };
}

// ---------------- Guruji calendar ----------------
function datesBetween(from, to) {
  const ok = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '');
  if (!ok(from) || !ok(to) || to < from) throw ApiError.badRequest('from and to must be YYYY-MM-DD, with to >= from');
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    out.push(d);
    if (out.length > 62) throw ApiError.badRequest('Select at most 62 days');
  }
  return out;
}

export async function addBlockRange(userId, { from, to, slot = BLOCK_SLOTS.FULL }) {
  if (!Object.values(BLOCK_SLOTS).includes(slot)) throw ApiError.badRequest('Invalid slot');
  const dates = datesBetween(from, to);
  // check the ends first, so a range is never half saved
  if (from < todayIST() || to > addDays(todayIST(), BOOKING_LIMITS.MAX_DAYS_AHEAD)) throw ApiError.badRequest('Dates are outside the allowed range');
  const clash = await Booking.find({
    guruji_id: userId, date: { $in: dates }, slot_active: true,
    ...(slot !== BLOCK_SLOTS.FULL && { slot }),
  }).select('date').lean();
  // check everything first, so a range is never half saved because of a booking
  if (clash.length) throw ApiError.conflict(`You have bookings on: ${[...new Set(clash.map((b) => b.date))].join(', ')}`);
  const blocks = [];
  for (const date of dates) blocks.push(await guruji.addBlock(userId, { date, slot }));
  return { blocks };
}

export async function removeBlockRange(userId, { from, to }) {
  const res = await AvailabilityBlock.deleteMany({ guruji_id: userId, date: { $in: datesBetween(from, to) } });
  return { removed: res.deletedCount };
}

/** One sorted list of bookings and holidays for the calendar screen. */
export async function calendarList(userId, month) {
  if (!/^\d{4}-\d{2}$/.test(month ?? '')) throw ApiError.badRequest('month=YYYY-MM is required');
  const { start, endExclusive } = monthRange(month);
  const date = { $gte: start, $lt: endExclusive };
  const [blocks, bookings] = await Promise.all([
    AvailabilityBlock.find({ guruji_id: userId, date }).lean(),
    Booking.find({ guruji_id: userId, date, slot_active: true, status: { $ne: S.PENDING_PAYMENT } })
      .populate('user_id', 'full_name')
      .populate('pooja_id', 'name')
      .lean(),
  ]);
  const items = [
...blocks.map((b) => ({ type: 'HOLIDAY', id: b._id, date: b.date, slot: b.slot, note: b.note ?? '' })),
    ...bookings.map((b) => ({
      type: 'BOOKING', id: b._id, date: b.date, slot: b.slot, time: b.time, status: b.status,
      client_name: b.user_id?.full_name ?? null, pooja: b.pooja_id?.name ?? null,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''));
  return { month, items };
}

// ---------------- KYC plans ----------------
export async function kycPlans() {
  const s = await getSettings();
  const paid = s.plans.filter((p) => p.is_active !== false).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  return [{ code: 'FREE', name: 'Free trial', price: 0, duration_days: s.free_trial_days, is_featured: false }, ...paid];
}

// ---------------- notifications ----------------
export async function myNotifications(userId, query) {
  const pg = getPagination(query);
  const [rows, total] = await Promise.all([
    Notification.find({ user_id: userId }).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).lean(),
    Notification.countDocuments({ user_id: userId }),
  ]);
  return paged(rows, total, pg);
}

export async function markRead(userId) {
  await Notification.updateMany({ user_id: userId, read_at: null }, { read_at: new Date() });
  return null;
}

export async function saveFcmToken(userId, token) {
  if (!token) throw ApiError.badRequest('fcm_token is required');
  await User.updateOne({ _id: userId }, { fcm_token: token });
  return null;
}
