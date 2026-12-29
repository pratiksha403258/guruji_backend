import mongoose from 'mongoose';

const commissionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    type: { type: String, enum: ['PERCENT', 'FLAT'], required: true },
    value: {
      type: Number,
      required: true,
      min: 0,
      validate: { validator(v) { return this.type !== 'PERCENT' || v <= 100; }, message: 'Percent cannot exceed 100' },
    },
    is_default: { type: Boolean, default: false }, // used for Gurujis with no commission assigned
    is_active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Commission = mongoose.model('Commission', commissionSchema);
