// import mongoose from 'mongoose';

// const { Schema } = mongoose;

// const bilingual = { en: { type: String, required: true, trim: true }, mr: { type: String, default: '', trim: true } };

// const poojaSchema = new Schema(
//   {
//     name: bilingual,
//     category: { type: String, default: 'General', trim: true },
//     icon_url: { type: String, default: null },
//     samagri_items: [
//       {
//         _id: false,
//         name: bilingual,
//         qty: { type: String, default: '' },
//       },
//     ],
//     is_active: { type: Boolean, default: true, index: true },
//   },
//   { timestamps: true }
// );

// poojaSchema.index({ 'name.en': 1 }, { unique: true });

// export const Pooja = mongoose.model('Pooja', poojaSchema);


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
    // Custom pooja: created by a Guruji, only that Guruji offers it. Not shown in the public master list.
    is_custom: { type: Boolean, default: false },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

// Catalog poojas have created_by = null (unique name). Each Guruji's custom poojas are unique per Guruji.
poojaSchema.index({ 'name.en': 1, created_by: 1 }, { unique: true, name: 'name_en_created_by_unique' });

export const Pooja = mongoose.model('Pooja', poojaSchema);