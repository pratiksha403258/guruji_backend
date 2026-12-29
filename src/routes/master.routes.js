import { Router } from 'express';
import * as c from '../controllers/master.controller.js';
import { validate } from '../middlewares/validate.middleware.js';
import { poojaFilterSchema, localityFilterSchema } from '../validators/search.validator.js';

/**
 * @openapi
 * /poojas:
 *   get:
 *     tags: [Master]
 *     summary: List master poojas
 *     responses:
 *       200: { description: Pooja list }
 */
export const poojaRoutes = Router().get('/', validate(poojaFilterSchema), c.poojas);

/**
 * @openapi
 * /localities:
 *   get:
 *     tags: [Master]
 *     summary: List localities
 *     responses:
 *       200: { description: Locality list }
 */
export const localityRoutes = Router().get('/', validate(localityFilterSchema), c.localities);

/**
 * @openapi
 * /config:
 *   get:
 *     tags: [Master]
 *     summary: App config (flags, fees, plans)
 *     responses:
 *       200: { description: Config }
 */
export const configRoutes = Router().get('/', c.config);