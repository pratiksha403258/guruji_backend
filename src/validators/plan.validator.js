import { z } from 'zod';
import { emptyObj } from './common.js';

const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{2,30}$/, 'Code must be 2-30 letters, numbers, - or _');

const fields = {
  name: z.string().trim().min(2, 'Name is required').max(60),
  description: z.string().trim().max(200),
  price: z.number().int('Price must be a whole number of rupees').min(0).max(100000),
  duration_days: z.number().int().min(1).max(3650),
  is_featured: z.boolean(),
  is_active: z.boolean(),
  sort_order: z.number().int().min(0).max(1000),
};

export const listPlansSchema = z.object({
  body: emptyObj,
  query: z.object({ q: z.string().trim().max(60).optional() }),
  params: emptyObj,
});

export const createPlanSchema = z.object({
  body: z.object({
    code,
    name: fields.name,
    description: fields.description.optional().default(''),
    price: fields.price,
    duration_days: fields.duration_days,
    is_featured: fields.is_featured.optional().default(false),
    is_active: fields.is_active.optional().default(true),
    sort_order: fields.sort_order.optional().default(0),
  }),
  query: emptyObj,
  params: emptyObj,
});

// the code never changes: old purchases and payments refer to it
export const updatePlanSchema = z.object({
  body: z
    .object({
      name: fields.name.optional(),
      description: fields.description.optional(),
      price: fields.price.optional(),
      duration_days: fields.duration_days.optional(),
      is_featured: fields.is_featured.optional(),
      is_active: fields.is_active.optional(),
      sort_order: fields.sort_order.optional(),
    })
    .refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
  query: emptyObj,
  params: z.object({ code }),
});

export const planCodeSchema = z.object({
  body: emptyObj,
  query: emptyObj,
  params: z.object({ code }),
});