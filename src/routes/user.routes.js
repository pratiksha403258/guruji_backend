import { Router } from 'express';
import * as c from '../controllers/user.controller.js';
import { validate } from '../middlewares/validate.middleware.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';
import { ROLES } from '../config/constants.js';
import { updateMeSchema } from '../validators/user.validator.js';

const router = Router();
router.patch('/me', authenticate, requireRole(ROLES.USER, ROLES.GURUJI), validate(updateMeSchema), c.updateMe);
export default router;
