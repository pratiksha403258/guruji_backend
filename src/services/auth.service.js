import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.model.js';
import { RefreshToken } from '../models/RefreshToken.model.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt.js';
import { normalizePhone } from '../utils/phone.js';
import { ApiError } from '../utils/ApiError.js';
import { ROLES, PROFILE_COMPLETION, KYC_STATUS } from '../config/constants.js';

const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

export function computeProfileCompletion(user) {
  if (user.role === ROLES.USER) {
    return user.full_name ? PROFILE_COMPLETION.COMPLETE : PROFILE_COMPLETION.INCOMPLETE;
  }
  if (user.role === ROLES.GURUJI) {
    if (user.kyc_status === KYC_STATUS.VERIFIED) return PROFILE_COMPLETION.COMPLETE;
    // A rejected Guruji must fix and re-upload, so the app treats it as INCOMPLETE (kyc_status tells why)
    if (user.kyc_status === KYC_STATUS.REJECTED) return PROFILE_COMPLETION.INCOMPLETE;
    if (user.profile_completed) return PROFILE_COMPLETION.PENDING_KYC;
    return PROFILE_COMPLETION.INCOMPLETE;
  }
  return PROFILE_COMPLETION.COMPLETE;
}

export const publicUser = (user) => ({
  id: user._id,
  phone: user.phone,
  role: user.role,
  full_name: user.full_name,
  full_name_mr: user.full_name_mr,
  pref_lang: user.pref_lang,
  kyc_status: user.kyc_status ?? null,
  // ── KYC plan selected by Guruji (free 3 months / basic / featured) ──
  kyc_plan: user.kyc_plan ?? null,
  // ── Commission assigned to this Guruji (if any) ──
  commission_id: user.commission_id ?? null,
  profile_completed: user.profile_completed ?? false,
  is_active: user.is_active,
});

/** Issue an access + refresh pair and store the refresh token hash */
async function issueTokens(user, meta = {}) {
  const access_token = signAccessToken({ sub: user._id.toString(), role: user.role });
  // jti makes every refresh token unique even if two are signed in the same second
  const refresh_token = signRefreshToken({ sub: user._id.toString(), jti: crypto.randomUUID() });
  const { exp } = jwt.decode(refresh_token);

  await RefreshToken.create({
    user_id: user._id,
    token_hash: hashToken(refresh_token),
    user_agent: meta.userAgent || null,
    ip: meta.ip || null,
    expires_at: new Date(exp * 1000), // follows JWT_REFRESH_EXPIRES (now 90d)
  });
  return { access_token, refresh_token };
}

export async function loginOrRegister({ phone: rawPhone, role, fcm_token, meta = {} }) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw ApiError.badRequest('Invalid phone number');

  let user = await User.findOne({ phone });

  if (user && user.role !== role) {
    throw ApiError.conflict(`This phone is already registered as ${user.role}. Use the correct app.`);
  }

  // Admins are seeded, never self-registered
  if (!user && role === ROLES.ADMIN) throw ApiError.forbidden('Admin account not found');

  let isNewUser = false;

  if (!user) {
    isNewUser = true;
    const createPayload = {
      phone,
      role,
      fcm_token: fcm_token || null,
      last_login_at: new Date(),
    };

    if (role === ROLES.GURUJI) {
      createPayload.kyc_status = KYC_STATUS.PENDING;
      // Default free 3-month trial at registration; can be changed when submitting KYC
      const now = new Date();
      const trialEnd = new Date(now);
      trialEnd.setMonth(trialEnd.getMonth() + 3);
      createPayload.kyc_plan = {
        code: 'FREE',
        starts_at: now,
        expires_at: trialEnd,
      };
    }

    try {
      user = await User.create(createPayload);
    } catch (err) {
      if (err.code !== 11000) throw err;
      user = await User.findOne({ phone }); // two parallel first logins
      isNewUser = false;
    }
  } else {
    if (!user.is_active) throw ApiError.forbidden('This account has been deactivated');
    const updates = { last_login_at: new Date() };
    if (fcm_token) updates.fcm_token = fcm_token;
    user = await User.findByIdAndUpdate(user._id, updates, { new: true });
  }

  const tokens = await issueTokens(user, meta);

  return {
    ...tokens,
    user: publicUser(user),
    profile_completion: computeProfileCompletion(user),
    is_new_user: isNewUser,
  };
}

export async function rotateRefreshToken({ refresh_token, meta = {} }) {
  let decoded;
  try {
    decoded = verifyRefreshToken(refresh_token);
  } catch {
    throw ApiError.unauthorized('Invalid or expired refresh token');
  }

  const record = await RefreshToken.findOne({ token_hash: hashToken(refresh_token) });
  if (!record) throw ApiError.unauthorized('Refresh token not recognised');

  // Reuse of an already-rotated token means it may have been stolen: kill every session of this user
  if (record.is_revoked) {
    await RefreshToken.updateMany({ user_id: record.user_id }, { is_revoked: true });
    throw ApiError.unauthorized('Refresh token reused. Please log in again');
  }

  // Hard expiry check (belt + suspenders; TTL index cleans up later)
  if (record.expires_at && record.expires_at.getTime() < Date.now()) {
    await RefreshToken.updateOne({ _id: record._id }, { is_revoked: true });
    throw ApiError.unauthorized('Refresh token expired. Please log in again');
  }

  const user = await User.findById(decoded.sub);
  if (!user || !user.is_active) throw ApiError.unauthorized('User not found');

  // Atomic revoke so two parallel refresh calls cannot both succeed
  const revoked = await RefreshToken.findOneAndUpdate(
    { _id: record._id, is_revoked: false },
    { is_revoked: true }
  );
  if (!revoked) throw ApiError.unauthorized('Refresh token already used');

  // Sliding session: keep the user logged in by issuing a fresh pair on every rotation.
  // The new refresh token gets a full 90-day TTL (JWT_REFRESH_EXPIRES), so as long as the
  // app refreshes at least once every 90 days the user never has to log in again.
  const tokens = await issueTokens(user, meta);

  return {
    ...tokens,
    user: publicUser(user),
    profile_completion: computeProfileCompletion(user),
  };
}

export async function logout({ refresh_token, userId }) {
  if (!refresh_token) return;
  await RefreshToken.updateOne(
    { token_hash: hashToken(refresh_token), user_id: userId },
    { is_revoked: true }
  );
}

/**
 * Revoke ALL sessions for a user (e.g. on password reset, suspicious activity,
 * or when admin deactivates an account).
 */
export async function logoutAll(userId) {
  await RefreshToken.updateMany({ user_id: userId, is_revoked: false }, { is_revoked: true });
}