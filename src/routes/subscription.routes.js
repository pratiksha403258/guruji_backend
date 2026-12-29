import { Router } from 'express';
import * as c from '../controllers/subscription.controller.js';
import { validate } from '../middlewares/validate.middleware.js';
import * as v from '../validators/subscription.validator.js';

// mounted under /guruji, so authenticate + requireRole(GURUJI) are already applied
const router = Router();

/**
 * @openapi
 * /guruji/subscription:
 *   get:
 *     tags: [Subscription]
 *     summary: Get my current plan
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Current plan }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/', c.myPlan);

/**
 * @openapi
 * /guruji/subscription/purchase:
 *   post:
 *     tags: [Subscription]
 *     summary: Start a plan purchase
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [plan_code]
 *             properties:
 *               plan_code: { type: string, example: 'FEATURED' }
 *     responses:
 *       200: { description: Order created, awaiting payment }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.post('/purchase', validate(v.purchaseSchema), c.purchase);

/**
 * @openapi
 * /guruji/subscription/{id}/verify-payment:
 *   post:
 *     tags: [Subscription]
 *     summary: Verify subscription payment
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
 *               razorpay_order_id: { type: string }
 *               razorpay_payment_id: { type: string }
 *               razorpay_signature: { type: string }
 *     responses:
 *       200: { description: Subscription activated }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.post('/:id/verify-payment', validate(v.verifySchema), c.verifyPayment);

export default router;