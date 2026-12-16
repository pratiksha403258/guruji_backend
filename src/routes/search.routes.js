import { Router } from 'express';
import * as c from '../controllers/search.controller.js';
import { validate } from '../middlewares/validate.middleware.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';
import { ROLES } from '../config/constants.js';
import * as v from '../validators/search.validator.js';

const router = Router();
router.use(authenticate, requireRole(ROLES.USER));



router.get('/', validate(v.searchSchema), c.search);
router.get('/all', validate(v.listSchema), c.list);

router.get('/compare', validate(v.compareSchema), c.compare);
router.get('/:id/reviews', validate(v.gurujiReviewsSchema), c.reviews);   // NEW
router.get('/:id', validate(v.gurujiPublicSchema), c.profile);

export default router;
