import mongoose from 'mongoose';

const { Schema } = mongoose;

const bilingual = { en: { type: String, required: true, trim: true }, mr: { type: String, default: '', trim: true } };

const poojaSchema = new Schema(
  {
    name: bilingual,
    category: { type: String, default: 'General', trim: true },
    icon_url: { type: String, default: null },
    samagri_items: [
      {
        _id: false,
        name: bilingual,
        qty: { type: String, default: '' },
      },
    ],
    is_active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

poojaSchema.index({ 'name.en': 1 }, { unique: true });

export const Pooja = mongoose.model('Pooja', poojaSchema);
