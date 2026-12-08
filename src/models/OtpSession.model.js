import mongoose from 'mongoose';
import { ROLES } from '../config/constants.js';

const otpSessionSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, index: true },
    role: { type: String, enum: Object.values(ROLES), required: true },
    otp_hash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    is_used: { type: Boolean, default: false },
    expires_at: { type: Date, required: true, index: { expires: 0 } }, // TTL index
  },
  { timestamps: true }
);

// Rate limiting: count docs by phone in last N min
otpSessionSchema.index({ phone: 1, createdAt: -1 });

export const OtpSession = mongoose.model('OtpSession', otpSessionSchema);