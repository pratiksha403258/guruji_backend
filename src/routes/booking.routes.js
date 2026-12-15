import { Router } from 'express';
import * as c from '../controllers/booking.controller.js';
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
router.post('/:id/start', requireRole(GURUJI), validate(v.startSchema), c.start);
router.post('/:id/complete', requireRole(GURUJI), validate(v.bookingIdSchema), c.complete);
router.post('/:id/review', requireRole(USER), validate(v.reviewSchema), c.review);
router.get('/:id/otp', requireRole(USER), validate(v.bookingIdSchema), c.otp); 

export default router;
