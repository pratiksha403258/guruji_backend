import { z } from 'zod';
import { BLOCK_SLOTS } from '../config/constants.js';
import { objectId, dateStr, pageQuery } from './common.js';
import { createBookingSchema } from './booking.validator.js';

// multipart and query values arrive as text
const flag = z.preprocess((v) => (v === 'true' ? true : v === 'false' ? false : v), z.boolean());
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time must be HH:mm');

export const id = z.object({ id: objectId });
export const page = z.object({ ...pageQuery });
export const clientList = z.object({ q: z.string().trim().max(60).optional(), ...pageQuery });
export const search = z.object({ q: z.string().trim().max(60).optional() });

const commissionFields = {
  name: z.string().trim().min(2).max(60),
  type: z.enum(['PERCENT', 'FLAT']),
  value: z.number().min(0).max(100000),
  is_default: z.boolean(),
  is_active: z.boolean(),
};
export const createCommission = z.object({
  ...commissionFields,
  is_default: commissionFields.is_default.optional(),
  is_active: commissionFields.is_active.optional(),
});
export const updateCommission = z.object(commissionFields).partial();
export const assignCommission = z.object({ commission_id: objectId.nullable() });
export const assignCommissionMany = z.object({
  guruji_ids: z.array(objectId).min(1).max(100),
  commission_id: objectId.nullable(),
});
const sliderFields = {
  title: z.string().trim().max(120).optional(),
  link: z.string().trim().max(500).optional(),
  sort_order: z.coerce.number().int().min(0).max(1000).optional(),
};
export const createSlider = z.object({ placement: z.string(), ...sliderFields });
export const updateSlider = z.object({ ...sliderFields, is_active: flag.optional() });
export const sliderList = z.object({ placement: z.string().optional() });

// dateStr accepts DD-MM-YYYY or YYYY-MM-DD, like your other endpoints
export const blockRange = z.object({ from: dateStr, to: dateStr, slot: z.enum(Object.values(BLOCK_SLOTS)).optional() });
export const dateRange = z.object({ from: dateStr, to: dateStr });
export const calendar = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'month must be YYYY-MM') });

export const review = z.object({ rating: z.coerce.number().int().min(1).max(5), comment: z.string().trim().max(500).optional() });
export const batch = z.object({
  items: z.array(createBookingSchema.shape.body.extend({ time: time.optional() })).min(1).max(10),
});
export const fcmToken = z.object({ fcm_token: z.string().min(1).max(500) });
