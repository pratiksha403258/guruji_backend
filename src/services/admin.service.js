import { User } from '../models/User.model.js';
import { GurujiProfile } from '../models/GurujiProfile.model.js';
import { GurujiPooja } from '../models/GurujiPooja.model.js';
import { Booking } from '../models/Booking.model.js';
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

export async function listGurujis({ kyc_status, q, ...rest }) {
  const pg = getPagination(rest);
  const filter = {};
  if (kyc_status) filter.kyc_status = kyc_status;
  // "pending" means: submitted and waiting for a decision
  if (kyc_status === KYC_STATUS.PENDING) filter['kyc.submitted_at'] = { $ne: null };

  if (q) {
    const safe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const users = await User.find({ role: ROLES.GURUJI, $or: [{ phone: new RegExp(safe) }, { full_name: new RegExp(safe, 'i') }] })
      .select('_id')
      .limit(200)
      .lean();
    filter.user_id = { $in: users.map((u) => u._id) };
  }

  const [rows, total] = await Promise.all([
    GurujiProfile.find(filter)
      .sort({ 'kyc.submitted_at': -1, createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit)
      .populate('user_id', 'full_name phone is_active createdAt')
      .lean(),
    GurujiProfile.countDocuments(filter),
  ]);

  return paged(
    rows
      .filter((r) => r.user_id)
      .map((r) => ({
        id: r.user_id._id,
        full_name: r.user_id.full_name,
        phone: r.user_id.phone,
        kyc_status: r.kyc_status,
        experience_years: r.experience_years,
        photo_url: storage.photoUrl(r.photo),
        submitted_at: r.kyc.submitted_at,
        registered_at: r.user_id.createdAt,
      })),
    total,
    pg
  );
}

export async function getGuruji(id) {
  const [profile, offers] = await Promise.all([
    GurujiProfile.findOne({ user_id: id }).populate('user_id', 'full_name phone is_active createdAt').populate('service_locality_ids', 'name').lean(),
    GurujiPooja.find({ guruji_id: id }).populate('pooja_id', 'name').lean(),
  ]);
  if (!profile?.user_id) throw ApiError.notFound('Guruji not found');
  return {
    id: profile.user_id._id,
    full_name: profile.user_id.full_name,
    phone: profile.user_id.phone,
    is_active: profile.user_id.is_active,
    registered_at: profile.user_id.createdAt,
    photo_url: storage.photoUrl(profile.photo),
    bio: profile.bio,
    experience_years: profile.experience_years,
    pathshala_name: profile.pathshala_name,
    education: profile.education,
    languages: profile.languages,
    specializations: profile.specializations,
    service_areas: profile.service_locality_ids,
    kyc: {
      status: profile.kyc_status,
      rejection_reason: profile.kyc.rejection_reason,
      submitted_at: profile.kyc.submitted_at,
      verified_at: profile.kyc.verified_at,
      // short-lived signed links: the files themselves are never public
      aadhaar_url: signKycUrl(profile.kyc.aadhaar_file),
      certificate_urls: profile.kyc.certificate_files.map(signKycUrl),
    },
    poojas: offers.filter((o) => o.pooja_id).map((o) => ({
      pooja_id: o.pooja_id._id,
      name: o.pooja_id.name,
      fee_without_samagri: o.fee_without_samagri,
      fee_with_samagri: o.fee_with_samagri,
      is_active: o.is_active,
    })),
    stats: { rating_avg: profile.rating_avg, rating_count: profile.rating_count, total_poojas_completed: profile.total_poojas_completed },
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

export async function listBookings({ status, date, guruji_id, needs_reassignment, ...rest }) {
  const pg = getPagination(rest);
  const filter = {};
  if (status) filter.status = status;
  if (date) filter.date = date;
  if (guruji_id) filter.guruji_id = guruji_id;
  if (needs_reassignment) filter.needs_reassignment = needs_reassignment === 'true';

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
      payment: { status: b.payment.status, refunded_amount: b.payment.refunded_amount, refund_failed: b.payment.refund_failed || undefined },
      needs_reassignment: b.needs_reassignment,
      cancel_reason: b.cancel_reason,
      created_at: b.createdAt,
    })),
    total,
    pg
  );
}
