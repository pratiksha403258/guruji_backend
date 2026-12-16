// import { releaseExpiredLocks } from '../services/booking.service.js';

// /**
//  * Every minute: bookings still unpaid after the lock window are EXPIRED and their slot is freed.
//  * Safe to run on several server instances at once (the update is idempotent).
//  * Search and booking also release expired locks for the slot they touch, so users never wait for this tick.
//  */
// export function startSlotReleaseJob(intervalMs = 60 * 1000) {
//   const tick = async () => {
//     try {
//       const n = await releaseExpiredLocks();
//       if (n) console.log(`[slot-release] expired ${n} unpaid booking(s)`);
//     } catch (err) {
//       console.error('[slot-release] failed', err.message);
//     }
//   };
//   const timer = setInterval(tick, intervalMs);
//   timer.unref();
//   return () => clearInterval(timer);
// }




import { releaseExpiredLocks, expireUnaccepted } from '../services/booking.service.js';
import { expireFeatured } from '../services/subscription.service.js';

/**
 * Every minute: (1) bookings still unpaid after the lock window are EXPIRED and their slot is freed,
 * (2) paid bookings the Guruji did not accept in time are cancelled, the slot is freed and the family is refunded.
 * (3) the "featured" badge is removed from Gurujis whose paid plan has ended.
 * Safe to run on several server instances at once (the update is idempotent).
 * Search and booking also release expired locks for the slot they touch, so users never wait for this tick.
 */
export function startSlotReleaseJob(intervalMs = 60 * 1000) {
  const tick = async () => {
    try {
      const n = await releaseExpiredLocks();
      if (n) console.log(`[slot-release] expired ${n} unpaid booking(s)`);
      const m = await expireUnaccepted();
      if (m) console.log(`[slot-release] cancelled ${m} booking(s) the Guruji did not accept`);
      const f = await expireFeatured();
      if (f) console.log(`[slot-release] removed featured badge from ${f} Guruji(s)`);
    } catch (err) {
      console.error('[slot-release] failed', err.message);
    }
  };
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}