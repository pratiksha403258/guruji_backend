// import mongoose from 'mongoose';
// import { KYC_STATUS } from '../config/constants.js';

// const { Schema } = mongoose;

// const educationSchema = new Schema(
//   {
//     degree: { type: String, required: true, trim: true, maxlength: 120 },
//     institute: { type: String, default: '', trim: true, maxlength: 160 },
//     year: { type: Number, default: null },
//   },
//   { _id: false }
// );

// const gurujiProfileSchema = new Schema(
//   {
//     user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },

//     // ---- Profile (Step 1) ----
//     photo: { type: String, default: null }, // stored file name, URL built on the way out
//     bio: { en: { type: String, default: '', maxlength: 1000 }, mr: { type: String, default: '', maxlength: 1000 } },
//     experience_years: { type: Number, default: 0, min: 0, max: 80 },
//     pathshala_name: { type: String, default: '', trim: true, maxlength: 160 },
//     education: { type: [educationSchema], default: [] },
//     languages: { type: [String], default: [] },
//     specializations: { type: [String], default: [] },
//     service_locality_ids: [{ type: Schema.Types.ObjectId, ref: 'Locality' }],
//     profile_saved_at: { type: Date, default: null },

//     // ---- KYC (Step 2) ----
//     kyc_status: { type: String, enum: Object.values(KYC_STATUS), default: KYC_STATUS.PENDING },
//     kyc: {
//       aadhaar_file: { type: String, default: null }, // private file name (image/pdf only, never the number)
//       certificate_files: { type: [String], default: [] },
//       rejection_reason: { type: String, default: null },
//       submitted_at: { type: Date, default: null },
//       verified_at: { type: Date, default: null },
//       verified_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
//     },

//     // ---- Listing / subscription ----
//     trial_ends_at: { type: Date, default: null },
//     subscription_expires_at: { type: Date, default: null },
//     is_featured: { type: Boolean, default: false },

//     // ---- Stats ----
//     total_poojas_completed: { type: Number, default: 0 },
//     rating_sum: { type: Number, default: 0 },
//     rating_count: { type: Number, default: 0 },
//     rating_avg: { type: Number, default: 0 },
//   },
//   { timestamps: true }
// );

// gurujiProfileSchema.index({ kyc_status: 1, 'kyc.submitted_at': -1 });
// gurujiProfileSchema.index({ kyc_status: 1, service_locality_ids: 1 });

// export const GurujiProfile = mongoose.model('GurujiProfile', gurujiProfileSchema);


import mongoose from 'mongoose';
import { KYC_STATUS } from '../config/constants.js';

const { Schema } = mongoose;

const educationSchema = new Schema(
  {
    degree: { type: String, required: true, trim: true, maxlength: 120 },
    institute: { type: String, default: '', trim: true, maxlength: 160 },
    year: { type: Number, default: null },
  },
  { _id: false }
);

const gurujiProfileSchema = new Schema(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },

    // ---- Profile (Step 1) ----
    photo: { type: String, default: null }, // stored file name, URL built on the way out
    bio: { en: { type: String, default: '', maxlength: 1000 }, mr: { type: String, default: '', maxlength: 1000 } },
    experience_years: { type: Number, default: 0, min: 0, max: 80 },
    pathshala_name: { type: String, default: '', trim: true, maxlength: 160 },
    education: { type: [educationSchema], default: [] },
    languages: { type: [String], default: [] },
    specializations: { type: [String], default: [] },
    service_locality_ids: [{ type: Schema.Types.ObjectId, ref: 'Locality' }],
    profile_saved_at: { type: Date, default: null },

    // ---- KYC (Step 2) ----
    kyc_status: { type: String, enum: Object.values(KYC_STATUS), default: KYC_STATUS.PENDING },
    kyc: {
      aadhaar_file: { type: String, default: null }, // private file name (image/pdf only, never the number)
      certificate_files: { type: [String], default: [] },
      rejection_reason: { type: String, default: null },
      submitted_at: { type: Date, default: null },
      verified_at: { type: Date, default: null },
      verified_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    },

    // ---- Listing / subscription ----
    trial_ends_at: { type: Date, default: null },
    subscription_expires_at: { type: Date, default: null },
    is_featured: { type: Boolean, default: false },

    // Selected plan details (updated when subscription payment is verified)
    active_subscription: {
      subscription_id: { type: Schema.Types.ObjectId, ref: 'Subscription', default: null },
      plan_code: { type: String, default: null }, // e.g. 'STARTER', 'FEATURED', 'GOLD'
      plan_name: { type: String, default: null },
      status: { type: String, enum: ['ACTIVE', 'EXPIRED', null], default: null },
      is_active: { type: Boolean, default: false },
      expires_at: { type: Date, default: null },
    },

    // ---- Stats ----
    total_poojas_completed: { type: Number, default: 0 },
    rating_sum: { type: Number, default: 0 },
    rating_count: { type: Number, default: 0 },
    rating_avg: { type: Number, default: 0 },
  },
  { timestamps: true }
);

gurujiProfileSchema.index({ kyc_status: 1, 'kyc.submitted_at': -1 });
gurujiProfileSchema.index({ kyc_status: 1, service_locality_ids: 1 });

export const GurujiProfile = mongoose.model('GurujiProfile', gurujiProfileSchema);