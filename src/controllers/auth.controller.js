import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as otpService from '../services/otp.service.js';
import * as authService from '../services/auth.service.js';

export const sendOtp = asyncHandler(async (req, res) => {
  const { phone, role } = req.body;
  const result = await otpService.sendOtp({ phone, role });
  return ApiResponse(res, 200, result, 'OTP sent successfully');
});

export const verifyOtp = asyncHandler(async (req, res) => {
  const { phone, otp, role, fcm_token } = req.body;

  // 1. Validate OTP
  const verified = await otpService.verifyOtp({ phone, otp, role });

  // 2. Login/register
  const result = await authService.loginOrRegister({
    phone: verified.phone,
    role: verified.role,
    fcm_token,
    meta: {
      userAgent: req.headers['user-agent'],
      ip: req.ip,
    },
  });

  return ApiResponse(res, 200, result, 'Login successful');
});

export const refreshToken = asyncHandler(async (req, res) => {
  const result = await authService.rotateRefreshToken({
    refresh_token: req.body.refresh_token,
    meta: {
      userAgent: req.headers['user-agent'],
      ip: req.ip,
    },
  });
  return ApiResponse(res, 200, result, 'Token refreshed');
});

export const logout = asyncHandler(async (req, res) => {
  await authService.logout({
    refresh_token: req.body?.refresh_token,
    userId: req.user?._id,
  });
  return ApiResponse(res, 200, null, 'Logged out');
});

export const getMe = asyncHandler(async (req, res) => {
  const user = req.user;
  return ApiResponse(res, 200, {
    ...authService.publicUser(user),
    profile_completion: authService.computeProfileCompletion(user),
  });
});
