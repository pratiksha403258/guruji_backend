// import { Router } from 'express';
// import * as c from '../controllers/subscription.controller.js';
// import { validate } from '../middlewares/validate.middleware.js';
// import * as v from '../validators/subscription.validator.js';

// // mounted under /guruji, so authenticate + requireRole(GURUJI) are already applied
// const router = Router();

// router.get('/', c.myPlan);
// router.post('/purchase', validate(v.purchaseSchema), c.purchase);
// router.post('/:id/verify-payment', validate(v.verifySchema), c.verifyPayment);

// export default router;



import { Router } from 'express';
import * as c from '../controllers/subscription.controller.js';
import { validate } from '../middlewares/validate.middleware.js';
import * as v from '../validators/subscription.validator.js';

// mounted under /guruji, so authenticate + requireRole(GURUJI) are already applied
const router = Router();

router.get('/', c.myPlan);
router.post('/purchase', validate(v.purchaseSchema), c.purchase);
router.post('/:id/verify-payment', validate(v.verifySchema), c.verifyPayment);

export default router;