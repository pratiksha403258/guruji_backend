import { Router } from 'express';
import * as c from '../controllers/user.controller.js';
import { validate } from '../middlewares/validate.middleware.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';
import { ROLES } from '../config/constants.js';
import { updateMeSchema } from '../validators/user.validator.js';

const router = Router();

/**
 * @openapi
 * /users/me:
 *   patch:
 *     tags: [Users]
 *     summary: Update my profile
 *     description: |
 *       Update name / language / FCM token. If you send `full_name` without
 *       `full_name_mr`, the server auto-generates the Marathi transliteration.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdateMeRequest' }
 *     responses:
 *       200: { description: Profile updated }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.patch('/me', authenticate, requireRole(ROLES.USER, ROLES.GURUJI), validate(updateMeSchema), c.updateMe);

export default router;