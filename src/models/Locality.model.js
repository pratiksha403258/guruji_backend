import mongoose from 'mongoose';

const localitySchema = new mongoose.Schema(
  {
    name: {
      en: { type: String, required: true, trim: true },
      mr: { type: String, default: '', trim: true },
    },
    pincode: { type: String, default: '', trim: true },
    is_active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

localitySchema.index({ 'name.en': 1 }, { unique: true });

export const Locality = mongoose.model('Locality', localitySchema);
