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

/**
 * @openapi
 * /bookings:
 *   post:
 *     tags: [Bookings]
 *     summary: Create a booking (locks slot)
 *     description: |
 *       Creates a booking in `PENDING_PAYMENT`. The slot is **locked** for `SLOT_LOCK_MINUTES`.
 *       Next step: `POST /bookings/{id}/verify-payment` (Razorpay OR COD).
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateBookingRequest' }
 *     responses:
 *       201: { description: Slot locked. Complete the payment to confirm }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.post('/', requireRole(USER), validate(v.createBookingSchema), c.create);

/**
 * @openapi
 * /bookings:
 *   get:
 *     tags: [Bookings]
 *     summary: List my bookings
 *     description: |
 *       Role-scoped: CUSTOMER sees own, GURUJI sees assigned.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: status, schema: { type: string } }
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, default: 20 } }
 *     responses:
 *       200: { description: Paginated list }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/', requireRole(USER, GURUJI), validate(v.listBookingsSchema), c.list);

/**
 * @openapi
 * /bookings/{id}:
 *   get:
 *     tags: [Bookings]
 *     summary: Get booking detail
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Booking detail }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get('/:id', requireRole(USER, GURUJI), validate(v.bookingIdSchema), c.detail);

/**
 * @openapi
 * /bookings/{id}/verify-payment:
 *   post:
 *     tags: [Bookings]
 *     summary: Verify payment or select COD
 *     description: |
 *       - Razorpay: `payment_method: "RAZORPAY"` + order/payment/signature ids
 *       - COD: `payment_method: "COD"` (nothing charged)
 *       Moves booking to `PENDING_GURUJI_APPROVAL`.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/VerifyPaymentRequest' }
 *     responses:
 *       200: { description: Payment received / COD selected }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.post('/:id/verify-payment', requireRole(USER), validate(v.verifyPaymentSchema), c.verifyPayment);

/**
 * @openapi
 * /bookings/{id}/cancel:
 *   post:
 *     tags: [Bookings]
 *     summary: Cancel a booking
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CancelBookingRequest' }
 *     responses:
 *       200: { description: Booking cancelled }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.post('/:id/cancel', requireRole(USER, GURUJI), validate(v.cancelSchema), c.cancel);

/**
 * @openapi
 * /bookings/{id}/status:
 *   patch:
 *     tags: [Bookings]
 *     summary: Guruji accepts or denies a booking
 *     description: |
 *       CONFIRMED → customer waits for arrival; start OTP unlocked after arrival.
 *       DENIED → customer refunded (if paid).
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/RespondBookingRequest' }
 *     responses:
 *       200: { description: Booking confirmed / denied }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.patch('/:id/status', requireRole(GURUJI), validate(v.respondSchema), c.respond);

/**
 * @openapi
 * /bookings/{id}/otp:
 *   get:
 *     tags: [Bookings]
 *     summary: Customer fetches start OTP (after Guruji arrival)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Start OTP }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.get('/:id/otp', requireRole(USER), validate(v.bookingIdSchema), c.startOtp);

/**
 * @openapi
 * /bookings/{id}/arrived:
 *   get:
 *     tags: [Bookings]
 *     summary: Get arrival status
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Arrival status }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/:id/arrived', requireRole(USER, GURUJI), validate(v.bookingIdSchema), c.arrival);

/**
 * @openapi
 * /bookings/{id}/arrived:
 *   post:
 *     tags: [Bookings]
 *     summary: Guruji marks arrival (unlocks start OTP)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ArrivalRequest' }
 *     responses:
 *       200: { description: Arrival updated }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.post('/:id/arrived', requireRole(GURUJI), validate(v.arrivedSchema), c.arrived);

/**
 * @openapi
 * /bookings/{id}/start:
 *   post:
 *     tags: [Bookings]
 *     summary: Guruji starts the pooja with the start OTP
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/StartBookingRequest' }
 *     responses:
 *       200: { description: Pooja started }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.post('/:id/start', requireRole(GURUJI), validate(v.startSchema), c.start);

/**
 * @openapi
 * /bookings/{id}/complete:
 *   post:
 *     tags: [Bookings]
 *     summary: Guruji completes the pooja
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Pooja completed }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.post('/:id/complete', requireRole(GURUJI), validate(v.bookingIdSchema), c.complete);

/**
 * @openapi
 * /bookings/{id}/review:
 *   post:
 *     tags: [Bookings]
 *     summary: Customer submits a review
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ReviewRequest' }
 *     responses:
 *       200: { description: Review saved }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.post('/:id/review', requireRole(USER), validate(v.reviewSchema), c.review);

/**
 * @openapi
 * /bookings/{id}/review:
 *   get:
 *     tags: [Bookings]
 *     summary: Get booking review
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Review }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/:id/review', requireRole(USER, GURUJI), validate(v.bookingIdSchema), c.bookingReview);

/**
 * @openapi
 * /bookings/{id}/location:
 *   post:
 *     tags: [Bookings]
 *     summary: Guruji pings live location
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               lat: { type: number, example: 19.9975 }
 *               lng: { type: number, example: 73.7898 }
 *     responses:
 *       200: { description: Location updated }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.post('/:id/location', requireRole(GURUJI), validate(lv.pingSchema), loc.ping);

/**
 * @openapi
 * /bookings/{id}/location:
 *   get:
 *     tags: [Bookings]
 *     summary: Get Guruji's latest location
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Latest location }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/:id/location', requireRole(USER, GURUJI), validate(v.bookingIdSchema), loc.get);

export default router;