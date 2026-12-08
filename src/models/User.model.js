import mongoose from 'mongoose';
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

export const User = mongoose.model('User', userSchema);
