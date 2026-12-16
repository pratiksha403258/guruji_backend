// export const ROLES = Object.freeze({
//   USER: 'USER',
//   GURUJI: 'GURUJI',
//   ADMIN: 'ADMIN',
// });

// export const LANGUAGES = Object.freeze({
//   EN: 'en',
//   MR: 'mr',
// });

// export const KYC_STATUS = Object.freeze({
//   PENDING: 'PENDING',
//   VERIFIED: 'VERIFIED',
//   REJECTED: 'REJECTED',
// });

// export const PROFILE_COMPLETION = Object.freeze({
//   INCOMPLETE: 'INCOMPLETE',
//   PENDING_KYC: 'PENDING_KYC',
//   COMPLETE: 'COMPLETE',
// });

// export const SLOTS = Object.freeze({
//   MORNING: 'MORNING',
//   AFTERNOON: 'AFTERNOON',
//   EVENING: 'EVENING',
// });

// // A calendar block can cover a single slot or the whole day
// export const BLOCK_SLOTS = Object.freeze({ ...SLOTS, FULL: 'FULL' });

// // Slot start hour in IST (used for the 24-hour cancellation rule)
// export const SLOT_START_HOUR_IST = Object.freeze({
//   MORNING: 7,
//   AFTERNOON: 12,
//   EVENING: 17,
// });

// export const BOOKING_STATUS = Object.freeze({
//   PENDING_PAYMENT: 'PENDING_PAYMENT',
//   CONFIRMED: 'CONFIRMED',
//   STARTED: 'STARTED',
//   COMPLETED: 'COMPLETED',
//   CANCELLED_BY_USER: 'CANCELLED_BY_USER',
//   CANCELLED_BY_GURUJI: 'CANCELLED_BY_GURUJI',
//   EXPIRED: 'EXPIRED',
// });

// export const PAYMENT_STATUS = Object.freeze({
//   CREATED: 'CREATED',
//   PAID: 'PAID',
//   PARTIALLY_REFUNDED: 'PARTIALLY_REFUNDED',
//   REFUNDED: 'REFUNDED',
//   FAILED: 'FAILED',
// });

// // Bookings in these statuses hold the slot
// export const SLOT_HOLDING_STATUSES = [
//   BOOKING_STATUS.PENDING_PAYMENT,
//   BOOKING_STATUS.CONFIRMED,
//   BOOKING_STATUS.STARTED,
//   BOOKING_STATUS.COMPLETED,
// ];

// export const BOOKING_LIMITS = Object.freeze({
//   MAX_DAYS_AHEAD: 180,
//   MAX_START_OTP_ATTEMPTS: 5,
//   CANCEL_FREE_HOURS: 24,
//   MIN_LEAD_HOURS: 3, // a slot must start at least this many hours from now
//   MAX_PENDING_PER_USER: 3, // unpaid slot locks one family can hold at once
// });


export const ROLES = Object.freeze({
  USER: 'USER',
  GURUJI: 'GURUJI',
  ADMIN: 'ADMIN',
});

export const LANGUAGES = Object.freeze({
  EN: 'en',
  MR: 'mr',
});

export const KYC_STATUS = Object.freeze({
  PENDING: 'PENDING',
  VERIFIED: 'VERIFIED',
  REJECTED: 'REJECTED',
});

export const PROFILE_COMPLETION = Object.freeze({
  INCOMPLETE: 'INCOMPLETE',
  PENDING_KYC: 'PENDING_KYC',
  COMPLETE: 'COMPLETE',
});

export const SLOTS = Object.freeze({
  MORNING: 'MORNING',
  AFTERNOON: 'AFTERNOON',
  EVENING: 'EVENING',
});

// A calendar block can cover a single slot or the whole day
export const BLOCK_SLOTS = Object.freeze({ ...SLOTS, FULL: 'FULL' });

// Slot start hour in IST (used for the 24-hour cancellation rule)
export const SLOT_START_HOUR_IST = Object.freeze({
  MORNING: 7,
  AFTERNOON: 12,
  EVENING: 17,
});

export const BOOKING_STATUS = Object.freeze({
  PENDING_PAYMENT: 'PENDING_PAYMENT',
  AWAITING_GURUJI: 'AWAITING_GURUJI', // paid, waiting for the Guruji to accept
  CONFIRMED: 'CONFIRMED', // Guruji accepted: the family now gets the start OTP
  STARTED: 'STARTED',
  COMPLETED: 'COMPLETED',
  CANCELLED_BY_USER: 'CANCELLED_BY_USER',
  CANCELLED_BY_GURUJI: 'CANCELLED_BY_GURUJI',
  EXPIRED: 'EXPIRED',
  DENIED: 'DENIED', // Guruji refused the request, family refunded
  NOT_ACCEPTED: 'NOT_ACCEPTED', // Guruji did not accept in time, family refunded
});

export const PAYMENT_STATUS = Object.freeze({
  CREATED: 'CREATED',
  PAID: 'PAID',
  PARTIALLY_REFUNDED: 'PARTIALLY_REFUNDED',
  REFUNDED: 'REFUNDED',
  FAILED: 'FAILED',
});

// Bookings in these statuses hold the slot
export const SLOT_HOLDING_STATUSES = [
  BOOKING_STATUS.PENDING_PAYMENT,
  BOOKING_STATUS.AWAITING_GURUJI,
  BOOKING_STATUS.CONFIRMED,
  BOOKING_STATUS.STARTED,
  BOOKING_STATUS.COMPLETED,
];

export const BOOKING_LIMITS = Object.freeze({
  MAX_DAYS_AHEAD: 180,
  MAX_START_OTP_ATTEMPTS: 5,
  CANCEL_FREE_HOURS: 24,
  MIN_LEAD_HOURS: 3, // a slot must start at least this many hours from now
  ACCEPT_WINDOW_MINUTES: 120, // time the Guruji has to accept a paid booking before it is auto-cancelled and refunded
  MAX_PENDING_PER_USER: 3, // unpaid slot locks one family can hold at once
});