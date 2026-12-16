import { z } from 'zod';
import { objectId, emptyObj, idParams, pageQuery } from './common.js';
import { SUBSCRIPTION_STATUS } from '../models/Subscription.model.js';

export const purchaseSchema = z.object({
  body: z.object({ plan_code: z.string().trim().min(1, 'plan_code is required').max(40) }),
  query: emptyObj,
  params: emptyObj,
});

export const verifySchema = z.object({
  body: z.object({
    razorpay_order_id: z.string().trim().min(1),
    razorpay_payment_id: z.string().trim().min(1),
    razorpay_signature: z.string().trim().min(1),
  }),
  query: emptyObj,
  params: idParams,
});

export const adminListSchema = z.object({
  body: emptyObj,
  query: z.object({
    status: z.enum(Object.values(SUBSCRIPTION_STATUS)).optional(),
    guruji_id: objectId.optional(),
    ...pageQuery,
  }),
  params: emptyObj,
});