// import mongoose from 'mongoose';

// const { Schema } = mongoose;

// // Audit log of every payment-related event (orders, captures, refunds, webhooks)
// const paymentSchema = new Schema(
//   {
//     // a payment belongs to a booking OR to a subscription purchase
//     booking_id: { type: Schema.Types.ObjectId, ref: 'Booking', default: null, index: true },
//     subscription_id: { type: Schema.Types.ObjectId, ref: 'Subscription', default: null, index: true },
//     user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
//     type: { type: String, enum: ['ORDER', 'PAYMENT', 'REFUND'], required: true },
//     provider: { type: String, enum: ['mock', 'razorpay'], required: true },
//     order_id: { type: String, default: null, index: true },
//     payment_id: { type: String, default: null },
//     refund_id: { type: String, default: null },
//     amount: { type: Number, required: true }, // rupees
//     status: { type: String, required: true }, // CREATED | PAID | REFUNDED | FAILED
//     note: { type: String, default: null },
//     raw: { type: Schema.Types.Mixed, default: null },
//   },
//   { timestamps: true }
// );

// paymentSchema.index({ type: 1, payment_id: 1 });

// paymentSchema.pre('validate', function () {
//   if (!this.booking_id && !this.subscription_id) throw new Error('booking_id or subscription_id is required');
// });

// export const Payment = mongoose.model('Payment', paymentSchema);




import mongoose from 'mongoose';

const { Schema } = mongoose;

// Audit log of every payment-related event (orders, captures, refunds, webhooks)
const paymentSchema = new Schema(
  {
    // a payment belongs to a booking OR to a subscription purchase
    booking_id: { type: Schema.Types.ObjectId, ref: 'Booking', default: null, index: true },
    subscription_id: { type: Schema.Types.ObjectId, ref: 'Subscription', default: null, index: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['ORDER', 'PAYMENT', 'REFUND'], required: true },
    provider: { type: String, enum: ['mock', 'razorpay', 'cod'], required: true },
    order_id: { type: String, default: null, index: true },
    payment_id: { type: String, default: null },
    refund_id: { type: String, default: null },
    amount: { type: Number, required: true }, // rupees
    status: { type: String, required: true }, // CREATED | PAID | REFUNDED | FAILED | COD_PENDING | CANCELLED
    note: { type: String, default: null },
    raw: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

paymentSchema.index({ type: 1, payment_id: 1 });

paymentSchema.pre('validate', function () {
  if (!this.booking_id && !this.subscription_id) throw new Error('booking_id or subscription_id is required');
});

export const Payment = mongoose.model('Payment', paymentSchema);