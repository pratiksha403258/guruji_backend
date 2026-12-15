// import mongoose from 'mongoose';

// const planSchema = new mongoose.Schema(
//   {
//     code: { type: String, required: true, trim: true },
//     name: { type: String, required: true, trim: true },
//     price: { type: Number, required: true, min: 0 },
//     duration_days: { type: Number, default: 30, min: 1 },
//     is_featured: { type: Boolean, default: false },
//   },
//   { _id: false }
// );

// // Single document (key = 'global')
// const settingSchema = new mongoose.Schema(
//   {
//     key: { type: String, default: 'global', unique: true },
//     is_subscription_enabled: { type: Boolean, default: false },
//     free_trial_days: { type: Number, default: 90, min: 0 },
//     convenience_fee: { type: Number, default: 29, min: 0 },
//     advance_token: { type: Number, default: 100, min: 0 },
//     plans: {
//       type: [planSchema],
//       default: [
//         { code: 'STARTER', name: 'Starter', price: 99, duration_days: 30, is_featured: false },
//         { code: 'FEATURED', name: 'Featured Top Listing', price: 299, duration_days: 30, is_featured: true },
//       ],
//     },
//   },
//   { timestamps: true }
// );

// export const Setting = mongoose.model('Setting', settingSchema);


import mongoose from 'mongoose';

const planSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    description: { type: String, default: '', trim: true, maxlength: 200 },
    duration_days: { type: Number, default: 30, min: 1 },
    is_featured: { type: Boolean, default: false },
    is_active: { type: Boolean, default: true }, // false = hidden from the app, old purchases unaffected
    sort_order: { type: Number, default: 0 }, // smaller shows first in the app
  },
  { _id: false }
);

// Single document (key = 'global')
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'global', unique: true },
    is_subscription_enabled: { type: Boolean, default: false },
    free_trial_days: { type: Number, default: 90, min: 0 },
    convenience_fee: { type: Number, default: 29, min: 0 },
    advance_token: { type: Number, default: 100, min: 0 },
    plans: {
      type: [planSchema],
      default: [
        { code: 'STARTER', name: 'Starter', price: 99, duration_days: 30, is_featured: false },
        { code: 'FEATURED', name: 'Featured Top Listing', price: 299, duration_days: 30, is_featured: true },
      ],
    },
  },
  { timestamps: true }
);

export const Setting = mongoose.model('Setting', settingSchema);