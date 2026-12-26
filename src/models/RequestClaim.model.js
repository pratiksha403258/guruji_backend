import mongoose from 'mongoose';

// The unique key guarantees that only one Guruji can win the same family + pooja + date + slot + time.
const requestClaimSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    booking_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
  },
  { timestamps: true }
);

export const RequestClaim = mongoose.model('RequestClaim', requestClaimSchema);
