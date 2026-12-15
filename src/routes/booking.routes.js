// import { Router } from 'express';
// import * as c from '../controllers/booking.controller.js';
// import { validate } from '../middlewares/validate.middleware.js';
// import { authenticate } from '../middlewares/auth.middleware.js';
// import { requireRole } from '../middlewares/role.middleware.js';
// import { ROLES } from '../config/constants.js';
// import * as v from '../validators/booking.validator.js';

// const router = Router();
// router.use(authenticate);

// const { USER, GURUJI } = ROLES;
// router.post('/', requireRole(USER), validate(v.createBookingSchema), c.create);
// router.get('/', requireRole(USER, GURUJI), validate(v.listBookingsSchema), c.list);
// router.get('/:id', requireRole(USER, GURUJI), validate(v.bookingIdSchema), c.detail);
// router.post('/:id/verify-payment', requireRole(USER), validate(v.verifyPaymentSchema), c.verifyPayment);
// router.post('/:id/cancel', requireRole(USER, GURUJI), validate(v.cancelSchema), c.cancel);
// router.patch('/:id/status', requireRole(GURUJI), validate(v.respondSchema), c.respond);
// router.post('/:id/arrived', requireRole(GURUJI), validate(v.arrivedSchema), c.arrived);
// router.post('/:id/start', requireRole(GURUJI), validate(v.startSchema), c.start);
// router.post('/:id/complete', requireRole(GURUJI), validate(v.bookingIdSchema), c.complete);
// router.post('/:id/review', requireRole(USER), validate(v.reviewSchema), c.review);

// export default router;





import { Router } from 'express';
import * as c from '../controllers/booking.controller.js';
import * as loc from '../controllers/location.controller.js';
import * as lv from '../validators/location.validator.js'; 
import { validate } from '../middlewares/validate.middleware.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';
import { ROLES } from '../config/constants.js';
import * as v from '../validators/booking.validator.js';

const router = Router();
router.use(authenticate);

const { USER, GURUJI } = ROLES;
router.post('/', requireRole(USER), validate(v.createBookingSchema), c.create);
router.get('/', requireRole(USER, GURUJI), validate(v.listBookingsSchema), c.list);
router.get('/:id', requireRole(USER, GURUJI), validate(v.bookingIdSchema), c.detail);
router.post('/:id/verify-payment', requireRole(USER), validate(v.verifyPaymentSchema), c.verifyPayment);
router.post('/:id/cancel', requireRole(USER, GURUJI), validate(v.cancelSchema), c.cancel);
router.patch('/:id/status', requireRole(GURUJI), validate(v.respondSchema), c.respond);
router.get('/:id/otp', requireRole(USER), validate(v.bookingIdSchema), c.startOtp);
router.get('/:id/arrived', requireRole(USER, GURUJI), validate(v.bookingIdSchema), c.arrival);
router.post('/:id/arrived', requireRole(GURUJI), validate(v.arrivedSchema), c.arrived);
router.post('/:id/start', requireRole(GURUJI), validate(v.startSchema), c.start);
router.post('/:id/complete', requireRole(GURUJI), validate(v.bookingIdSchema), c.complete);
router.post('/:id/review', requireRole(USER), validate(v.reviewSchema), c.review);
router.get('/:id/review', requireRole(USER, GURUJI), validate(v.bookingIdSchema), c.bookingReview);

// ✅ ADDED LOCATION ROUTES
router.post('/:id/location', requireRole(GURUJI), validate(lv.pingSchema), loc.ping);
router.get('/:id/location', requireRole(USER, GURUJI), validate(v.bookingIdSchema), loc.get);
export default router;