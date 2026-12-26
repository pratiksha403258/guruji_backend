import { Router } from 'express';
import * as c from '../controllers/search.controller.js';
import { validate } from '../middlewares/validate.middleware.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';
import { ROLES } from '../config/constants.js';
import * as v from '../validators/search.validator.js';

const router = Router();
router.use(authenticate, requireRole(ROLES.USER));

/**
 * @openapi
 * /gurujis:
 *   get:
 *     tags: [Search]
 *     summary: Search Gurujis
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: q, schema: { type: string } }
 *       - { in: query, name: pooja_id, schema: { type: string } }
 *       - { in: query, name: locality_id, schema: { type: string } }
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, default: 20 } }
 *     responses:
 *       200: { description: Guruji search results }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/', validate(v.searchSchema), c.search);

/**
 * @openapi
 * /gurujis/all:
 *   get:
 *     tags: [Search]
 *     summary: List all Gurujis (paginated)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Guruji list }
 */
router.get('/all', validate(v.listSchema), c.list);

/**
 * @openapi
 * /gurujis/compare:
 *   get:
 *     tags: [Search]
 *     summary: Compare Gurujis
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Comparison }
 */
router.get('/compare', validate(v.compareSchema), c.compare);

/**
 * @openapi
 * /gurujis/{id}/reviews:
 *   get:
 *     tags: [Search]
 *     summary: Public reviews for a Guruji
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Review list }
 */
router.get('/:id/reviews', validate(v.gurujiReviewsSchema), c.reviews);

/**
 * @openapi
 * /gurujis/{id}:
 *   get:
 *     tags: [Search]
 *     summary: Public Guruji profile
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Guruji profile }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get('/:id', validate(v.gurujiPublicSchema), c.profile);

export default router;