// import mongoose from 'mongoose';
// import { BOOKING_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, SLOTS } from '../config/constants.js';

// const { Schema } = mongoose;

// const bookingSchema = new Schema(
//   {
//     user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
//     guruji_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
//     pooja_id: { type: Schema.Types.ObjectId, ref: 'Pooja', required: true },
//     locality_id: { type: Schema.Types.ObjectId, ref: 'Locality', required: true },

//     date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
//     slot: { type: String, enum: Object.values(SLOTS), required: true },
//     with_samagri: { type: Boolean, required: true },

//     address: {
//       line: { type: String, required: true, trim: true, maxlength: 300 },
//       landmark: { type: String, default: '', trim: true, maxlength: 120 },
//       pincode: { type: String, default: '', trim: true },
//       lat: { type: Number, default: null },
//       lng: { type: Number, default: null },
//     },
//     notes: { type: String, default: '', maxlength: 500 },

//     // Frozen at booking time: later fee changes never touch this
//     price_snapshot: {
//       dakshina: { type: Number, required: true }, // total fee agreed with Guruji
//       advance_token: { type: Number, required: true }, // paid online, adjusted against dakshina
//       convenience_fee: { type: Number, required: true }, // platform fee, paid online
//       pay_online: { type: Number, required: true }, // advance_token + convenience_fee
//       balance_due: { type: Number, required: true }, // dakshina - advance_token, paid to Guruji in cash/UPI
//     },

//     status: {
//       type: String,
//       enum: Object.values(BOOKING_STATUS),
//       default: BOOKING_STATUS.PENDING_PAYMENT,
//       index: true,
//     },

//     // true while the booking holds the slot (see partial unique index below)
//     slot_active: { type: Boolean, default: true },
//     lock_expires_at: { type: Date, default: null },
//     accept_expires_at: { type: Date, default: null }, // deadline for the Guruji to accept (AWAITING_GURUJI only)

//     payment: {
//       method: { type: String, enum: Object.values(PAYMENT_METHOD), default: PAYMENT_METHOD.ONLINE }, // old bookings have none = ONLINE
//       status: { type: String, enum: Object.values(PAYMENT_STATUS), default: PAYMENT_STATUS.CREATED },
//       order_id: { type: String, default: null, index: true },
//       payment_id: { type: String, default: null },
//       paid_at: { type: Date, default: null },
//       refunded_amount: { type: Number, default: 0 },
//       refund_id: { type: String, default: null },
//       refund_failed: { type: Boolean, default: false },
//     },

//     // Start OTP (user shows it, Guruji types it). Plain value is never selected by default.
//     start_otp: { type: String, select: false },
//     start_otp_salt: { type: String, select: false },
//     start_otp_hash: { type: String, select: false },
//     start_attempts: { type: Number, default: 0 },
//     start_locked_until: { type: Date, default: null }, // set after too many wrong start OTPs; cleared (and attempts reset) when it passes

//     accepted_at: Date,
//     arrived_at: { type: Date, default: null }, // Guruji tapped "arrived: yes"; the start OTP is created and shown to the family from this moment
//     confirmed_at: Date,
//     started_at: Date,
//     completed_at: Date,
//     cancelled_at: Date,
//     cancelled_by: { type: Schema.Types.ObjectId, ref: 'User' },
//     cancel_reason: { type: String, default: null },
//     guruji_compensation: { type: Number, default: 0 },
//     needs_reassignment: { type: Boolean, default: false },
//     reassignments: [
//       {
//         _id: false,
//         from_guruji_id: Schema.Types.ObjectId,
//         to_guruji_id: Schema.Types.ObjectId,
//         by: Schema.Types.ObjectId,
//         reason: String,
//         at: Date,
//       },
//     ],

//     review: {
//       rating: { type: Number, min: 1, max: 5 },
//       comment: { type: String, maxlength: 500 },
//       images: [String], 
//       created_at: Date,
//     },
//   },
//   { timestamps: true }
// );

// /**
//  * NO DOUBLE BOOKING: only one slot-holding booking can exist per Guruji + date + slot.
//  * The database enforces it, so two simultaneous requests can never both succeed.
//  * Releasing a slot (cancel / expiry) sets slot_active=false, which removes the row from this index.
//  */
// bookingSchema.index(
//   { guruji_id: 1, date: 1, slot: 1 },
//   { unique: true, partialFilterExpression: { slot_active: true } }
// );
// bookingSchema.index({ status: 1, lock_expires_at: 1 });
// bookingSchema.index({ status: 1, accept_expires_at: 1 });
// bookingSchema.index({ date: 1, status: 1 });
// bookingSchema.index({ guruji_id: 1, 'review.created_at': -1 });

// export const Booking = mongoose.model('Booking', bookingSchema);


import mongoose from 'mongoose';
import { BOOKING_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, SLOTS } from '../config/constants.js';

const { Schema } = mongoose;

const bookingSchema = new Schema(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    guruji_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    pooja_id: { type: Schema.Types.ObjectId, ref: 'Pooja', required: true },
    locality_id: { type: Schema.Types.ObjectId, ref: 'Locality', required: true },

    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    slot: { type: String, enum: Object.values(SLOTS), required: true },
    time: { type: String, required: true, trim: true },
    with_samagri: { type: Boolean, required: true },
    address: {
      line: { type: String, required: true, trim: true, maxlength: 300 },
      landmark: { type: String, default: '', trim: true, maxlength: 120 },
      pincode: { type: String, default: '', trim: true },
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    notes: { type: String, default: '', maxlength: 500 },

    // Frozen at booking time: later fee changes never touch this
    price_snapshot: {
      dakshina: { type: Number, required: true }, // total fee agreed with Guruji
      advance_token: { type: Number, required: true }, // paid online, adjusted against dakshina
      convenience_fee: { type: Number, required: true }, // platform fee, paid online
      pay_online: { type: Number, required: true }, // advance_token + convenience_fee
      balance_due: { type: Number, required: true }, // dakshina - advance_token, paid to Guruji in cash/UPI
    },

    status: {
      type: String,
      enum: Object.values(BOOKING_STATUS),
      default: BOOKING_STATUS.PENDING_PAYMENT,
      index: true,
    },
    // true while the booking holds the slot (see partial unique index below)
    // requests sent to several Gurujis together: the first one to accept wins
    group_id: { type: String },
    group_won: Boolean,
    auto_cancelled: { type: Boolean, default: false }, // withdrawn because another Guruji accepted

    slot_active: { type: Boolean, default: true },
    lock_expires_at: { type: Date, default: null },
    accept_expires_at: { type: Date, default: null }, // deadline for the Guruji to accept (AWAITING_GURUJI only)

    payment: {
      method: { type: String, enum: Object.values(PAYMENT_METHOD), default: PAYMENT_METHOD.ONLINE }, // old bookings have none = ONLINE
      status: { type: String, enum: Object.values(PAYMENT_STATUS), default: PAYMENT_STATUS.CREATED },
      order_id: { type: String, default: null, index: true },
      payment_id: { type: String, default: null },
      paid_at: { type: Date, default: null },
      refunded_amount: { type: Number, default: 0 },
      refund_id: { type: String, default: null },
      refund_failed: { type: Boolean, default: false },
    },

    // Start OTP (user shows it, Guruji types it). Plain value is never selected by default.
    start_otp: { type: String, select: false },
    start_otp_salt: { type: String, select: false },
    start_otp_hash: { type: String, select: false },
    start_attempts: { type: Number, default: 0 },
    start_locked_until: { type: Date, default: null }, // set after too many wrong start OTPs; cleared (and attempts reset) when it passes

    accepted_at: Date,
    arrived_at: { type: Date, default: null }, // Guruji tapped "arrived: yes"; the start OTP is created and shown to the family from this moment
    confirmed_at: Date,
    started_at: Date,
    completed_at: Date,
    cancelled_at: Date,
    cancelled_by: { type: Schema.Types.ObjectId, ref: 'User' },
    cancel_reason: { type: String, default: null },
    guruji_compensation: { type: Number, default: 0 },
    needs_reassignment: { type: Boolean, default: false },
    reassignments: [
      {
        _id: false,
        from_guruji_id: Schema.Types.ObjectId,
        to_guruji_id: Schema.Types.ObjectId,
        by: Schema.Types.ObjectId,
        reason: String,
        at: Date,
      },
    ],

    review: {
      rating: { type: Number, min: 1, max: 5 },
      comment: { type: String, maxlength: 500 },
      images: [String],
      created_at: Date,
    },
  },
  { timestamps: true }
);

/**
 * NO DOUBLE BOOKING: only one slot-holding booking can exist per Guruji + date + slot.
 * The database enforces it, so two simultaneous requests can never both succeed.
 * Releasing a slot (cancel / expiry) sets slot_active=false, which removes the row from this index.
 */
bookingSchema.index(
  { guruji_id: 1, date: 1, slot: 1 },
  { unique: true, partialFilterExpression: { slot_active: true } }
);
bookingSchema.index({ status: 1, lock_expires_at: 1 });
bookingSchema.index({ status: 1, accept_expires_at: 1 });
bookingSchema.index({ date: 1, status: 1 });
bookingSchema.index({ guruji_id: 1, 'review.created_at': -1 });

// only one booking of a group can ever be accepted
bookingSchema.index({ group_id: 1 }, { unique: true, partialFilterExpression: { group_won: true } });

export const Booking = mongoose.model('Booking', bookingSchema);