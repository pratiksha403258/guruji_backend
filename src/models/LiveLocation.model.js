import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * The Guruji's LATEST position for one booking (one document per booking, overwritten on every ping).
 * No history is kept, and MongoDB deletes the document by itself 24 hours after the last ping.
 */
const liveLocationSchema = new Schema(
  {
    booking_id: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true },
    guruji_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    accuracy: { type: Number, default: null }, // metres
    speed: { type: Number, default: null }, // metres per second
    heading: { type: Number, default: null }, // degrees, 0 = north
    updated_at: { type: Date, required: true },
  },
  { timestamps: false }
);

liveLocationSchema.index({ updated_at: 1 }, { expireAfterSeconds: 24 * 60 * 60 });

export const LiveLocation = mongoose.model('LiveLocation', liveLocationSchema);