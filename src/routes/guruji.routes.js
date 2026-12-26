import { Router } from 'express';
import * as c from '../controllers/guruji.controller.js';
import { validate } from '../middlewares/validate.middleware.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';
import { uploadProfilePhoto, uploadKycDocs } from '../middlewares/upload.middleware.js';
import { parseJsonFields } from '../middlewares/parseJsonFields.middleware.js';
import { ROLES } from '../config/constants.js';
import * as v from '../validators/guruji.validator.js';
import subscriptionRoutes from './subscription.routes.js';

const router = Router();
router.use(authenticate, requireRole(ROLES.GURUJI));

/**
 * @openapi
 * /guruji/me:
 *   get:
 *     tags: [Guruji]
 *     summary: Get my Guruji state (profile, kyc, poojas summary)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Guruji state }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.get('/me', c.me);

/**
 * @openapi
 * /guruji/profile:
 *   put:
 *     tags: [Guruji]
 *     summary: Save Guruji profile
 *     description: |
 *       Multipart form-data. `education`, `languages`, `specializations`,
 *       `service_locality_ids` are sent as JSON strings and parsed server-side.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file: { type: string, format: binary }
 *               bio: { type: string }
 *               experience_years: { type: integer }
 *               locality_id: { type: string }
 *               education: { type: string }
 *               languages: { type: string }
 *               specializations: { type: string }
 *               service_locality_ids: { type: string }
 *     responses:
 *       200: { description: Profile saved }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.put(
  '/profile',
  uploadProfilePhoto,
  parseJsonFields('education', 'languages', 'specializations', 'service_locality_ids'),
  validate(v.saveProfileSchema),
  c.saveProfile
);

/**
 * @openapi
 * /guruji/kyc:
 *   post:
 *     tags: [Guruji]
 *     summary: Submit KYC documents
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               aadhaar_front: { type: string, format: binary }
 *               aadhaar_back: { type: string, format: binary }
 *               pan: { type: string, format: binary }
 *     responses:
 *       200: { description: KYC submitted for approval }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.post('/kyc', uploadKycDocs, c.submitKyc);

/**
 * @openapi
 * /guruji/poojas:
 *   get:
 *     tags: [Guruji]
 *     summary: List my poojas
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Pooja list }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */

router.get('/poojas', c.listPoojas);
/**
 * @openapi
 * /guruji/poojas/custom:
 *   get:
 *     tags: [Guruji]
 *     summary: List my custom poojas
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Custom pooja list }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/poojas/custom', c.listCustomPoojas);

/**
 * @openapi
 * /guruji/poojas/custom:
 *   post:
 *     tags: [Guruji]
 *     summary: Create a custom pooja (visible only to me)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/PoojaBody' }
 *     responses:
 *       201: { description: Custom pooja added }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.post('/poojas/custom', validate(v.createCustomPoojaSchema), c.createCustomPooja);

/**
 * @openapi
 * /guruji/poojas/custom/{poojaId}:
 *   delete:
 *     tags: [Guruji]
 *     summary: Delete (or hide) a custom pooja
 *     description: If the pooja has bookings, it is hidden instead of deleted.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: poojaId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Deleted or hidden }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.delete('/poojas/custom/:poojaId', validate(v.deleteCustomPoojaSchema), c.deleteCustomPooja);

/**
 * @openapi
 * /guruji/poojas/{poojaId}:
 *   put:
 *     tags: [Guruji]
 *     summary: Upsert a pooja for my listing
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: poojaId, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/PoojaBody' }
 *     responses:
 *       200: { description: Pooja saved }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.put('/poojas/:poojaId', validate(v.upsertGurujiPoojaSchema), c.upsertPooja);

/**
 * @openapi
 * /guruji/reviews:
 *   get:
 *     tags: [Guruji]
 *     summary: My reviews
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Review list }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/reviews', validate(v.myReviewsSchema), c.myReviews);

/**
 * @openapi
 * /guruji/availability:
 *   get:
 *     tags: [Guruji]
 *     summary: Get availability for a month
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: month, schema: { type: string, example: '2025-06' } }
 *     responses:
 *       200: { description: Availability }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/availability', validate(v.availabilityQuerySchema), c.getAvailability);

/**
 * @openapi
 * /guruji/availability:
 *   post:
 *     tags: [Guruji]
 *     summary: Block a date
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               date: { type: string, format: date }
 *               reason: { type: string, nullable: true }
 *     responses:
 *       201: { description: Date blocked }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.post('/availability', validate(v.addBlockSchema), c.addBlock);

/**
 * @openapi
 * /guruji/availability/{id}:
 *   delete:
 *     tags: [Guruji]
 *     summary: Remove a block
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Block removed }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.delete('/availability/:id', validate(v.deleteBlockSchema), c.removeBlock);

router.use('/subscription', subscriptionRoutes);

export default router;