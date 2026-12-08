import mongoose from 'mongoose';

const { Schema } = mongoose;

const gurujiPoojaSchema = new Schema(
  {
    guruji_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    pooja_id: { type: Schema.Types.ObjectId, ref: 'Pooja', required: true },
    fee_without_samagri: { type: Number, required: true, min: 0 },
    fee_with_samagri: { type: Number, required: true, min: 0 },
    duration_min: { type: Number, default: 60, min: 15, max: 1440 },
    is_active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

gurujiPoojaSchema.index({ guruji_id: 1, pooja_id: 1 }, { unique: true });
gurujiPoojaSchema.index({ pooja_id: 1, is_active: 1 });

export const GurujiPooja = mongoose.model('GurujiPooja', gurujiPoojaSchema);
