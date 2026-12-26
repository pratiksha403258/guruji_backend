import mongoose from 'mongoose';
import { BLOCK_SLOTS } from '../config/constants.js';

const { Schema } = mongoose;

const availabilityBlockSchema = new Schema(
  {
    guruji_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // IST calendar date
    slot: { type: String, enum: Object.values(BLOCK_SLOTS), required: true },
    note: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { timestamps: true }
);

availabilityBlockSchema.index({ guruji_id: 1, date: 1, slot: 1 }, { unique: true });
availabilityBlockSchema.index({ date: 1, slot: 1 });

export const AvailabilityBlock = mongoose.model('AvailabilityBlock', availabilityBlockSchema);
