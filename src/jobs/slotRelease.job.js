import { releaseExpiredLocks } from '../services/booking.service.js';

/**
 * Every minute: bookings still unpaid after the lock window are EXPIRED and their slot is freed.
 * Safe to run on several server instances at once (the update is idempotent).
 * Search and booking also release expired locks for the slot they touch, so users never wait for this tick.
 */
export function startSlotReleaseJob(intervalMs = 60 * 1000) {
  const tick = async () => {
    try {
      const n = await releaseExpiredLocks();
      if (n) console.log(`[slot-release] expired ${n} unpaid booking(s)`);
    } catch (err) {
      console.error('[slot-release] failed', err.message);
    }
  };
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
