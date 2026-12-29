import { Router } from 'express';
import * as c from '../controllers/admin.controller.js';
import { validate } from '../middlewares/validate.middleware.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';
import { ROLES } from '../config/constants.js';
import * as v from '../validators/admin.validator.js';
import * as m from '../validators/master.validator.js';
import * as sv from '../validators/subscription.validator.js';
import * as sub from '../controllers/subscription.controller.js';
import * as pv from '../validators/plan.validator.js';
import * as plan from '../controllers/plan.controller.js';

const router = Router();
router.use(authenticate, requireRole(ROLES.ADMIN));

/**
 * @openapi
 * /admin/dashboard:
 *   get:
 *     tags: [Admin]
 *     summary: Dashboard stats
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Stats }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.get('/dashboard', c.dashboard);

/**
 * @openapi
 * /admin/settings:
 *   get:
 *     tags: [Admin]
 *     summary: Get global settings
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Settings }
 */
router.get('/settings', c.getSettings);

/**
 * @openapi
 * /admin/settings:
 *   patch:
 *     tags: [Admin]
 *     summary: Update global settings
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/SettingsBody' }
 *     responses:
 *       200: { description: Settings updated }
 *       400: { $ref: '#/components/responses/BadRequest' }
 */
router.patch('/settings', validate(v.updateSettingsSchema), c.updateSettings);

/**
 * @openapi
 * /admin/gurujis:
 *   get:
 *     tags: [Admin]
 *     summary: List Gurujis
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: status, schema: { type: string } }
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, default: 20 } }
 *     responses:
 *       200: { description: Guruji list }
 */
router.get('/gurujis', validate(v.listGurujisSchema), c.listGurujis);

/**
 * @openapi
 * /admin/gurujis/{id}:
 *   get:
 *     tags: [Admin]
 *     summary: Get Guruji detail
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Guruji detail }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get('/gurujis/:id', validate(v.gurujiIdSchema), c.getGuruji);

/**
 * @openapi
 * /admin/gurujis/{id}/kyc:
 *   patch:
 *     tags: [Admin]
 *     summary: Approve or reject KYC
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/KycDecisionBody' }
 *     responses:
 *       200: { description: KYC decision saved }
 */
router.patch('/gurujis/:id/kyc', validate(v.kycDecisionSchema), c.decideKyc);

/**
 * @openapi
 * /admin/poojas:
 *   post:
 *     tags: [Admin]
 *     summary: Create master pooja
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/PoojaBody' }
 *     responses:
 *       201: { description: Pooja created }
 */
router.post('/poojas', validate(m.createPoojaSchema), c.createPooja);

/**
 * @openapi
 * /admin/poojas/{id}:
 *   patch:
 *     tags: [Admin]
 *     summary: Update master pooja
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/PoojaBody' }
 *     responses:
 *       200: { description: Pooja updated }
 */
router.patch('/poojas/:id', validate(m.updatePoojaSchema), c.updatePooja);
/**
 * @openapi
 * /admin/poojas/{id}:
 *   get:
 *     tags: [Admin]
 *     summary: Get one pooja
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Pooja detail }
 *       404: { $ref: '#/components/responses/NotFound' }
 *   delete:
 *     tags: [Admin]
 *     summary: Delete a pooja (booked poojas are deactivated)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Pooja removed }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get('/poojas/:id', validate(m.poojaIdSchema), c.getPooja);
router.delete('/poojas/:id', validate(m.poojaIdSchema), c.deletePooja);

/**
 * @openapi
 * /admin/localities:
 *   post:
 *     tags: [Admin]
 *     summary: Create locality
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/LocalityBody' }
 *     responses:
 *       201: { description: Locality created }
 */
router.post('/localities', validate(m.createLocalitySchema), c.createLocality);

/**
 * @openapi
 * /admin/localities/{id}:
 *   patch:
 *     tags: [Admin]
 *     summary: Update locality
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/LocalityBody' }
 *     responses:
 *       200: { description: Locality updated }
 */
router.patch('/localities/:id', validate(m.updateLocalitySchema), c.updateLocality);

/**
 * @openapi
 * /admin/plans:
 *   get:
 *     tags: [Admin]
 *     summary: List subscription plans
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Plan list }
 */
router.get('/plans', validate(pv.listPlansSchema), plan.list);

/**
 * @openapi
 * /admin/plans:
 *   post:
 *     tags: [Admin]
 *     summary: Create a plan
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Plan created }
 */
router.post('/plans', validate(pv.createPlanSchema), plan.create);

/**
 * @openapi
 * /admin/plans/{code}:
 *   patch:
 *     tags: [Admin]
 *     summary: Update a plan
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: code, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Plan updated }
 */
router.patch('/plans/:code', validate(pv.updatePlanSchema), plan.update);

/**
 * @openapi
 * /admin/plans/{code}:
 *   delete:
 *     tags: [Admin]
 *     summary: Delete a plan
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: code, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Plan deleted }
 */
router.delete('/plans/:code', validate(pv.planCodeSchema), plan.remove);

/**
 * @openapi
 * /admin/subscriptions:
 *   get:
 *     tags: [Admin]
 *     summary: List subscriptions
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Subscription list }
 */
router.get('/subscriptions', validate(sv.adminListSchema), sub.adminList);

/**
 * @openapi
 * /admin/bookings:
 *   get:
 *     tags: [Admin]
 *     summary: List all bookings
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Booking list }
 */
router.get('/bookings', validate(v.adminBookingsSchema), c.listBookings);

/**
 * @openapi
 * /admin/bookings/{id}/reassign:
 *   post:
 *     tags: [Admin]
 *     summary: Reassign booking to another Guruji
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ReassignBody' }
 *     responses:
 *       200: { description: Booking reassigned }
 */
router.post('/bookings/:id/reassign', validate(v.reassignSchema), c.reassign);
router.post(
  '/logout',
  validate(v.adminLogoutSchema),      // requires refresh_token, optional all_devices
  c.logout                             // single session (or all if all_devices=true)
);

router.post(
  '/logout-all',
  validate(v.adminLogoutAllSchema),
  c.logout                             // all_devices true → revoke every session
);

export default router;