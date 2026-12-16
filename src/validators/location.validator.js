import { z } from 'zod';
import { emptyObj, idParams } from './common.js';

// phones report -1 for "unknown speed / heading / accuracy": treat that as not sent
const optionalReading = (max) =>
  z
    .number()
    .max(max)
    .optional()
    .transform((v) => (v == null || v < 0 ? undefined : v));

export const pingSchema = z.object({
  body: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracy: optionalReading(100000),
    speed: optionalReading(1000),
    heading: optionalReading(360),
  }),
  query: emptyObj,
  params: idParams,
});