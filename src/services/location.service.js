// import { Booking } from '../models/Booking.model.js';
// import { LiveLocation } from '../models/LiveLocation.model.js';
// import { ApiError } from '../utils/ApiError.js';
// import { BOOKING_STATUS as S } from '../config/constants.js';
// import { slotStartAt } from '../utils/date.js';

// const HOUR = 3600 * 1000;
// const OPEN_BEFORE_HOURS = 3; // sharing opens this long before the slot starts
// const CLOSE_AFTER_HOURS = 3; // ...and closes this long after, if the Guruji never taps "arrived"
// const MIN_PING_GAP_MS = 3000; // pings closer together than this are ignored
// const STALE_AFTER_MS = 60 * 1000; // no ping for this long = Guruji's phone has probably lost signal
// const NEAR_METERS = 300;

// /** Distance in metres between two coordinates */
// export function distanceMeters(a, b) {
//   const rad = (d) => (d * Math.PI) / 180;
//   const dLat = rad(b.lat - a.lat);
//   const dLng = rad(b.lng - a.lng);
//   const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
//   return Math.round(2 * 6371000 * Math.asin(Math.sqrt(h)));
// }

// const destinationOf = (b) =>
//   b.address?.lat != null && b.address?.lng != null ? { lat: b.address.lat, lng: b.address.lng } : null;
// // TESTING ONLY: LOCATION_TEST_MODE=true skips the "3 hours before / after the slot" window
// const skipWindow = () => process.env.LOCATION_TEST_MODE === 'true';

// /** Is the Guruji allowed to share right now? One rule for both sides, so they always agree. */
// function sharingState(b) {
//   const start = slotStartAt(b.date, b.slot).getTime();
//   const opens_at = new Date(start - OPEN_BEFORE_HOURS * HOUR);
//   const closes_at = new Date(start + CLOSE_AFTER_HOURS * HOUR);
//   const now = Date.now();

//   let reason = null;
//   if (b.status !== S.CONFIRMED) reason = b.status === S.STARTED || b.status === S.COMPLETED ? 'arrived' : 'not_confirmed';
//   else if (b.arrived_at) reason = 'arrived';
//   else if (now < opens_at.getTime()) reason = 'not_started_yet';
//   else if (now > closes_at.getTime()) reason = 'window_over';
//   return { sharing: reason === null, reason, opens_at, closes_at };
// }

// const REASON_TEXT = {
//   not_confirmed: 'Location sharing is only available for a confirmed booking',
//   arrived: 'You have already arrived, location sharing has ended',
//   not_started_yet: `Location sharing opens ${OPEN_BEFORE_HOURS} hours before the slot`,
//   window_over: 'Location sharing for this booking has ended',
// };

// const SELECT = 'user_id guruji_id status arrived_at date slot address';

// /** Guruji app: POST /bookings/:id/location. Call every 5-10 seconds while travelling. */
// export async function pingLocation(user, id, { lat, lng, accuracy, speed, heading }) {
//   const b = await Booking.findOne({ _id: id, guruji_id: user._id }).select(SELECT).lean();
//   if (!b || [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status)) throw ApiError.notFound('Booking not found');

//   const state = sharingState(b);
//   if (!state.sharing) throw ApiError.conflict(REASON_TEXT[state.reason]);

//   const nowMs = Date.now();
//   const now = new Date(nowMs);
//   const cutoff = new Date(nowMs - MIN_PING_GAP_MS);
//   try {
//     // Only overwrites when the last ping is old enough. Otherwise the insert hits the unique booking_id and is ignored.
//     await LiveLocation.findOneAndUpdate(
//       { booking_id: b._id, updated_at: { $lt: cutoff } },
//       { $set: { guruji_id: user._id, lat, lng, accuracy: accuracy ?? null, speed: speed ?? null, heading: heading ?? null, updated_at: now } },
//       { upsert: true }
//     );
//   } catch (err) {
//     if (err.code === 11000) return { accepted: false, reason: 'too_frequent' };
//     throw err;
//   }

//   const dest = destinationOf(b);
//   const distance_m = dest ? distanceMeters({ lat, lng }, dest) : null;
//   return { accepted: true, updated_at: now, distance_m, near_address: distance_m == null ? null : distance_m <= NEAR_METERS };
// }

// /**
//  * GET /bookings/:id/location
//  *  - customer: where the Guruji is right now (only while sharing is open)
//  *  - Guruji: only whether sharing is open, so his app knows when to start / stop sending pings
//  */
// export async function getLocation(user, id) {
//   const b = await Booking.findById(id).select(SELECT).lean();
//   const isCustomer = b && String(b.user_id) === String(user._id);
//   const isGuruji = b && String(b.guruji_id) === String(user._id);
//   if (!b || (!isCustomer && !isGuruji)) throw ApiError.notFound('Booking not found');
//   if (isGuruji && [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status)) throw ApiError.notFound('Booking not found');

//   const state = sharingState(b);
//   const out = {
//     booking_id: b._id,
//     sharing: state.sharing,
//     reason: state.reason, // null while sharing; else not_confirmed | not_started_yet | window_over | arrived
//     opens_at: state.opens_at,
//     closes_at: state.closes_at,
//     destination: destinationOf(b),
//     location: null,
//     stale: null,
//     distance_m: null,
//   };
//   if (!isCustomer || !state.sharing) return out; // coordinates go to the customer only, and only while sharing

//   const loc = await LiveLocation.findOne({ booking_id: b._id }).lean();
//   if (!loc) return out; // sharing is open but the Guruji has not sent a position yet
//   out.location = { lat: loc.lat, lng: loc.lng, accuracy: loc.accuracy, speed: loc.speed, heading: loc.heading, updated_at: loc.updated_at };
//   out.stale = Date.now() - new Date(loc.updated_at).getTime() > STALE_AFTER_MS;
//   out.distance_m = out.destination ? distanceMeters(loc, out.destination) : null;
//   return out;
// }


import { Booking } from '../models/Booking.model.js';
import { LiveLocation } from '../models/LiveLocation.model.js';
import { ApiError } from '../utils/ApiError.js';
import { BOOKING_STATUS as S } from '../config/constants.js';
import { slotStartAt } from '../utils/date.js';

const HOUR = 3600 * 1000;
const OPEN_BEFORE_HOURS = 3; // sharing opens this long before the slot starts
const CLOSE_AFTER_HOURS = 3; // ...and closes this long after, if the Guruji never taps "arrived"
const MIN_PING_GAP_MS = 3000; // pings closer together than this are ignored
const STALE_AFTER_MS = 60 * 1000; // no ping for this long = Guruji's phone has probably lost signal
const NEAR_METERS = 300;

// TESTING ONLY: LOCATION_TEST_MODE=true in .env skips the "3 hours before / after the slot" window.
// Remove the line from .env (or set it to false) to get the normal time window back.
const skipWindow = () => process.env.LOCATION_TEST_MODE === 'true';

/** Distance in metres between two coordinates */
export function distanceMeters(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6371000 * Math.asin(Math.sqrt(h)));
}

const destinationOf = (b) =>
  b.address?.lat != null && b.address?.lng != null ? { lat: b.address.lat, lng: b.address.lng } : null;

/** Is the Guruji allowed to share right now? One rule for both sides, so they always agree. */
function sharingState(b) {
  const start = slotStartAt(b.date, b.slot).getTime();
  const opens_at = new Date(start - OPEN_BEFORE_HOURS * HOUR);
  const closes_at = new Date(start + CLOSE_AFTER_HOURS * HOUR);
  const now = Date.now();

  let reason = null;
  if (b.status !== S.CONFIRMED) reason = b.status === S.STARTED || b.status === S.COMPLETED ? 'arrived' : 'not_confirmed';
  else if (b.arrived_at) reason = 'arrived';
  else if (!skipWindow() && now < opens_at.getTime()) reason = 'not_started_yet';
  else if (!skipWindow() && now > closes_at.getTime()) reason = 'window_over';
  return { sharing: reason === null, reason, opens_at, closes_at };
}

const REASON_TEXT = {
  not_confirmed: 'Location sharing is only available for a confirmed booking',
  arrived: 'You have already arrived, location sharing has ended',
  not_started_yet: `Location sharing opens ${OPEN_BEFORE_HOURS} hours before the slot`,
  window_over: 'Location sharing for this booking has ended',
};

const SELECT = 'user_id guruji_id status arrived_at date slot address';

/** Guruji app: POST /bookings/:id/location. Call every 5-10 seconds while travelling. */
export async function pingLocation(user, id, { lat, lng, accuracy, speed, heading }) {
  const b = await Booking.findOne({ _id: id, guruji_id: user._id }).select(SELECT).lean();
  if (!b || [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status)) throw ApiError.notFound('Booking not found');

  const state = sharingState(b);
  if (!state.sharing) throw ApiError.conflict(REASON_TEXT[state.reason]);

  const nowMs = Date.now();
  const now = new Date(nowMs);
  const cutoff = new Date(nowMs - MIN_PING_GAP_MS);
  try {
    // Only overwrites when the last ping is old enough. Otherwise the insert hits the unique booking_id and is ignored.
    await LiveLocation.findOneAndUpdate(
      { booking_id: b._id, updated_at: { $lt: cutoff } },
      { $set: { guruji_id: user._id, lat, lng, accuracy: accuracy ?? null, speed: speed ?? null, heading: heading ?? null, updated_at: now } },
      { upsert: true }
    );
  } catch (err) {
    if (err.code === 11000) return { accepted: false, reason: 'too_frequent' };
    throw err;
  }

  const dest = destinationOf(b);
  const distance_m = dest ? distanceMeters({ lat, lng }, dest) : null;
  return { accepted: true, updated_at: now, distance_m, near_address: distance_m == null ? null : distance_m <= NEAR_METERS };
}

/**
 * GET /bookings/:id/location
 *  - customer: where the Guruji is right now (only while sharing is open)
 *  - Guruji: only whether sharing is open, so his app knows when to start / stop sending pings
 */
export async function getLocation(user, id) {
  const b = await Booking.findById(id).select(SELECT).lean();
  const isCustomer = b && String(b.user_id) === String(user._id);
  const isGuruji = b && String(b.guruji_id) === String(user._id);
  if (!b || (!isCustomer && !isGuruji)) throw ApiError.notFound('Booking not found');
  if (isGuruji && [S.PENDING_PAYMENT, S.EXPIRED].includes(b.status)) throw ApiError.notFound('Booking not found');

  const state = sharingState(b);
  const out = {
    booking_id: b._id,
    sharing: state.sharing,
    reason: state.reason, // null while sharing; else not_confirmed | not_started_yet | window_over | arrived
    opens_at: state.opens_at,
    closes_at: state.closes_at,
    destination: destinationOf(b),
    location: null,
    stale: null,
    distance_m: null,
  };
  if (!isCustomer || !state.sharing) return out; // coordinates go to the customer only, and only while sharing

  const loc = await LiveLocation.findOne({ booking_id: b._id }).lean();
  if (!loc) return out; // sharing is open but the Guruji has not sent a position yet
  out.location = { lat: loc.lat, lng: loc.lng, accuracy: loc.accuracy, speed: loc.speed, heading: loc.heading, updated_at: loc.updated_at };
  out.stale = Date.now() - new Date(loc.updated_at).getTime() > STALE_AFTER_MS;
  out.distance_m = out.destination ? distanceMeters(loc, out.destination) : null;
  return out;
}