// import mongoose from 'mongoose';
// import { ROLES, LANGUAGES, KYC_STATUS } from '../config/constants.js';

// const userSchema = new mongoose.Schema(
//   {
//     phone: {
//       type: String,
//       required: true,
//       unique: true,
//       trim: true,
//       match: /^\+91[6-9]\d{9}$/,
//     },
//     role: { type: String, enum: Object.values(ROLES), required: true, index: true },
//     full_name: { type: String, default: null, trim: true, maxlength: 80 },
//     full_name_mr: { type: String, default: null, trim: true, maxlength: 80 },
//     pref_lang: { type: String, enum: Object.values(LANGUAGES), default: LANGUAGES.EN },
//     fcm_token: { type: String, default: null },
//     is_active: { type: Boolean, default: true },
//     last_login_at: { type: Date, default: null },

//     // Guruji quick-access flags (full profile lives in GurujiProfile)
//     kyc_status: { type: String, enum: Object.values(KYC_STATUS), default: undefined },
//     profile_completed: { type: Boolean, default: false },
//   },
//   { timestamps: true }
// );

// userSchema.index({ role: 1, createdAt: -1 });

// export const User = mongoose.model('User', userSchema);


import mongoose from 'mongoose';
import { toMarathi } from '../utils/transliterate.js';
import { ROLES, LANGUAGES, KYC_STATUS } from '../config/constants.js';

const userSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      match: /^\+91[6-9]\d{9}$/,
    },
    role: { type: String, enum: Object.values(ROLES), required: true, index: true },
    full_name: { type: String, default: null, trim: true, maxlength: 80 },
    full_name_mr: { type: String, default: null, trim: true, maxlength: 80 },
    pref_lang: { type: String, enum: Object.values(LANGUAGES), default: LANGUAGES.EN },
    fcm_token: { type: String, default: null },
    is_active: { type: Boolean, default: true },
    last_login_at: { type: Date, default: null },

    // Guruji quick-access flags (full profile lives in GurujiProfile)
    kyc_status: { type: String, enum: Object.values(KYC_STATUS), default: undefined },
    profile_completed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, createdAt: -1 });

// Fill full_name_mr automatically whenever the English name changes
userSchema.pre('save', async function () {
  const typed = this.isModified('full_name_mr') && this.full_name_mr;
  if (this.isModified('full_name') && !typed) {
    this.full_name_mr = await toMarathi(this.full_name);
  }
});

userSchema.pre(['findOneAndUpdate', 'updateOne'], async function () {
  const update = this.getUpdate();
  const data = update?.$set ?? update;
  if (data?.full_name && !data.full_name_mr) {
    // Same name as before: keep the saved Marathi spelling (it may have been corrected by hand)
    const current = await this.model.findOne(this.getQuery()).select('full_name full_name_mr').lean();
    if (current?.full_name === data.full_name.trim() && current.full_name_mr) return;
    data.full_name_mr = await toMarathi(data.full_name);
  }
});

export const User = mongoose.model('User', userSchema);
