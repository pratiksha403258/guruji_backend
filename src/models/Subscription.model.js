import mongoose from 'mongoose';

const { Schema } = mongoose;

export const SUBSCRIPTION_STATUS = Object.freeze({
  PENDING_PAYMENT: 'PENDING_PAYMENT', // order created, money not received yet
  PAID: 'PAID', // paid and applied to the Guruji's listing
});

// One row per plan purchase by a Guruji. The plan is copied here so later price changes never touch old purchases.
const subscriptionSchema = new Schema(
  {
    guruji_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    plan: {
      code: { type: String, required: true },
      name: { type: String, required: true },
      price: { type: Number, required: true, min: 0 }, // rupees
      duration_days: { type: Number, required: true, min: 1 },
      is_featured: { type: Boolean, default: false },
    },
    status: { type: String, enum: Object.values(SUBSCRIPTION_STATUS), default: SUBSCRIPTION_STATUS.PENDING_PAYMENT, index: true },
    starts_at: { type: Date, default: null },
    expires_at: { type: Date, default: null },
    payment: {
      order_id: { type: String, default: null },
      payment_id: { type: String, default: null },
      paid_at: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

subscriptionSchema.index({ 'payment.order_id': 1 }, { unique: true, partialFilterExpression: { 'payment.order_id': { $type: 'string' } } });

export const Subscription = mongoose.model('Subscription', subscriptionSchema);