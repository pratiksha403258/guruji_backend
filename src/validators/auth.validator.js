import { z } from 'zod';
import { ROLES } from '../config/constants.js';

const roleEnum = z.enum([ROLES.USER, ROLES.GURUJI, ROLES.ADMIN]);

export const sendOtpSchema = z.object({
  body: z.object({
    phone: z.string().min(10, 'Phone is required').max(15),
    role: roleEnum,
  }),
  query: z.object({}).optional(),
  params: z.object({}).optional(),
});

export const verifyOtpSchema = z.object({
  body: z.object({
    phone: z.string().min(10).max(15),
    otp: z.string().regex(/^\d{4}$/, 'OTP must be 4 digits'),
    role: roleEnum,
    fcm_token: z.string().max(500).optional().nullable(),
  }),
  query: z.object({}).optional(),
  params: z.object({}).optional(),
});

export const refreshTokenSchema = z.object({
  body: z.object({ refresh_token: z.string().min(10) }),
  query: z.object({}).optional(),
  params: z.object({}).optional(),
});
