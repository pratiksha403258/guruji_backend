// import { Router } from 'express';
// import * as c from '../controllers/guruji.controller.js';
// import { validate } from '../middlewares/validate.middleware.js';
// import { authenticate } from '../middlewares/auth.middleware.js';
// import { requireRole } from '../middlewares/role.middleware.js';
// import { uploadProfilePhoto, uploadKycDocs } from '../middlewares/upload.middleware.js';
// import { parseJsonFields } from '../middlewares/parseJsonFields.middleware.js';
// import { ROLES } from '../config/constants.js';
// import * as v from '../validators/guruji.validator.js';
// import subscriptionRoutes from './subscription.routes.js';

// const router = Router();
// router.use(authenticate, requireRole(ROLES.GURUJI));

// router.get('/me', c.me);
// router.put(
//   '/profile',
//   uploadProfilePhoto,
//   parseJsonFields('education', 'languages', 'specializations', 'service_locality_ids'),
//   validate(v.saveProfileSchema),
//   c.saveProfile
// );
// router.post('/kyc', uploadKycDocs, c.submitKyc);

// router.get('/poojas', c.listPoojas);
// router.post('/poojas/custom', validate(v.createCustomPoojaSchema), c.createCustomPooja);
// router.delete('/poojas/custom/:poojaId', validate(v.deleteCustomPoojaSchema), c.deleteCustomPooja);
// router.put('/poojas/:poojaId', validate(v.upsertGurujiPoojaSchema), c.upsertPooja);

// router.get('/availability', validate(v.availabilityQuerySchema), c.getAvailability);
// router.post('/availability', validate(v.addBlockSchema), c.addBlock);
// router.delete('/availability/:id', validate(v.deleteBlockSchema), c.removeBlock);

// router.use('/subscription', subscriptionRoutes);

// export default router;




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

router.get('/me', c.me);
router.put(
  '/profile',
  uploadProfilePhoto,
  parseJsonFields('education', 'languages', 'specializations', 'service_locality_ids'),
  validate(v.saveProfileSchema),
  c.saveProfile
);
router.post('/kyc', uploadKycDocs, c.submitKyc);

router.get('/poojas', c.listPoojas);
router.post('/poojas/custom', validate(v.createCustomPoojaSchema), c.createCustomPooja);
router.delete('/poojas/custom/:poojaId', validate(v.deleteCustomPoojaSchema), c.deleteCustomPooja);
router.put('/poojas/:poojaId', validate(v.upsertGurujiPoojaSchema), c.upsertPooja);

router.get('/reviews', validate(v.myReviewsSchema), c.myReviews);

router.get('/availability', validate(v.availabilityQuerySchema), c.getAvailability);
router.post('/availability', validate(v.addBlockSchema), c.addBlock);
router.delete('/availability/:id', validate(v.deleteBlockSchema), c.removeBlock);

router.use('/subscription', subscriptionRoutes);

export default router;