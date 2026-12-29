import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { ROLES } from '../config/constants.js';
import * as v from '../validators/features.validator.js';
import { authenticate as auth } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';
import { uploadSliderImage, uploadReviewImages } from '../middlewares/uploadImages.middleware.js';
import * as f from '../services/features.service.js';
import * as commission from '../services/commission.service.js';
import * as slider from '../services/slider.service.js';
import * as booking from '../services/booking.service.js';

const check = (schema, data) => {
  const result = schema.safeParse(data ?? {});
  if (result.success) return result.data;
  const errors = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
  throw ApiError.badRequest(errors.map((e) => `${e.field}: ${e.message}`).join(', '), errors);
};
const idOf = (q) => check(v.id, q.params).id;

export default function featureRoutes() {
  const r = Router();
  const run = (fn, status = 200) => asyncHandler(async (req, res) => ApiResponse(res, status, await fn(req)));
  const admin = [auth, requireRole(ROLES.ADMIN)];
  const guruji = [auth, requireRole(ROLES.GURUJI)];
  const user = [auth, requireRole(ROLES.USER)];

  // ═══════════════════════════════════════════════════════════════════════════
  // 1) COMMISSIONS
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * @swagger
   * /admin/commissions:
   *   get:
   *     summary: List all commissions
   *     tags: [Commissions]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: List of commissions
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: array
   *                       items:
   *                         $ref: '#/components/schemas/Commission'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   */
  r.get('/admin/commissions', admin, run(() => commission.list()));

  /**
   * @swagger
   * /admin/commissions:
   *   post:
   *     summary: Create a commission
   *     tags: [Commissions]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/CreateCommissionBody'
   *     responses:
   *       201:
   *         description: Commission created
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       $ref: '#/components/schemas/Commission'
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   */
  r.post('/admin/commissions', admin, run((q) => commission.create(check(v.createCommission, q.body)), 201));

  /**
   * @swagger
   * /admin/commissions/{id}:
   *   patch:
   *     summary: Update a commission
   *     tags: [Commissions]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *         description: Commission ID
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/UpdateCommissionBody'
   *     responses:
   *       200:
   *         description: Commission updated
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       $ref: '#/components/schemas/Commission'
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   *       404:
   *         $ref: '#/components/responses/NotFound'
   */
  r.patch('/admin/commissions/:id', admin, run((q) => commission.update(idOf(q), check(v.updateCommission, q.body))));

  /**
   * @swagger
   * /admin/commissions/{id}:
   *   delete:
   *     summary: Delete a commission
   *     description: Also clears commission_id from all Gurujis using it
   *     tags: [Commissions]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *     responses:
   *       200:
   *         description: Commission deleted
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         id:
   *                           type: string
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   *       404:
   *         $ref: '#/components/responses/NotFound'
   */
  r.delete('/admin/commissions/:id', admin, run((q) => commission.remove(idOf(q))));

  /**
   * @swagger
   * /admin/gurujis/{id}/commission:
   *   put:
   *     summary: Assign a commission to a Guruji
   *     tags: [Commissions]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *         description: Guruji user ID
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/AssignCommissionBody'
   *     responses:
   *       200:
   *         description: Commission assigned
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         guruji_id:
   *                           type: string
   *                         commission_id:
   *                           type: string
   *                           nullable: true
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   *       404:
   *         $ref: '#/components/responses/NotFound'
   */
  r.put('/admin/gurujis/:id/commission', admin, run((q) => commission.assign(idOf(q), check(v.assignCommission, q.body).commission_id)));

/**
 * @openapi
 * /admin/gurujis/commission:
 *   put:
 *     tags: [Commissions]
 *     summary: Assign one commission to multiple Gurujis
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           example: { guruji_ids: ["GURUJI_USER_ID"], commission_id: "COMMISSION_ID" }
 *     responses:
 *       200: { description: Commission assigned }
 */
r.put('/admin/gurujis/commission', admin, run((q) => {
  const body = check(v.assignCommissionMany, q.body);
  return commission.assignMany(body.guruji_ids, body.commission_id);
}));
  // ═══════════════════════════════════════════════════════════════════════════
  // 2) SLIDERS
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * @swagger
   * /sliders:
   *   get:
   *     summary: List active public sliders
   *     tags: [Sliders]
   *     parameters:
   *       - in: query
   *         name: placement
   *         schema:
   *           type: string
   *         description: Filter by placement (e.g. HOME_TOP)
   *     responses:
   *       200:
   *         description: List of active sliders
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: array
   *                       items:
   *                         $ref: '#/components/schemas/Slider'
   */
  r.get('/sliders', run((q) => slider.list(check(v.sliderList, q.query))));

  /**
   * @swagger
   * /admin/sliders:
   *   get:
   *     summary: List all sliders (including inactive)
   *     tags: [Sliders]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: placement
   *         schema:
   *           type: string
   *     responses:
   *       200:
   *         description: List of all sliders
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: array
   *                       items:
   *                         $ref: '#/components/schemas/Slider'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   */
  r.get('/admin/sliders', admin, run((q) => slider.list(check(v.sliderList, q.query), { publicOnly: false })));

  /**
   * @swagger
   * /admin/sliders:
   *   post:
   *     summary: Create a slider
   *     description: Image must match the placement aspect ratio (within 2% tolerance)
   *     tags: [Sliders]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         multipart/form-data:
   *           schema:
   *             type: object
   *             required: [placement, image]
   *             properties:
   *               placement:
   *                 type: string
   *                 example: HOME_TOP
   *               title:
   *                 type: string
   *                 maxLength: 120
   *               link:
   *                 type: string
   *                 maxLength: 500
   *               sort_order:
   *                 type: integer
   *                 minimum: 0
   *                 maximum: 1000
   *               image:
   *                 type: string
   *                 format: binary
   *     responses:
   *       201:
   *         description: Slider created
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       $ref: '#/components/schemas/Slider'
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   */
  r.post('/admin/sliders', admin, uploadSliderImage, run((q) => slider.create(check(v.createSlider, q.body), q.file), 201));

  /**
   * @swagger
   * /admin/sliders/{id}:
   *   patch:
   *     summary: Update a slider
   *     tags: [Sliders]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/UpdateSliderBody'
   *     responses:
   *       200:
   *         description: Slider updated
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       $ref: '#/components/schemas/Slider'
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   *       404:
   *         $ref: '#/components/responses/NotFound'
   */
  r.patch('/admin/sliders/:id', admin, uploadSliderImage, run((q) =>
  slider.update(idOf(q), check(v.updateSlider, q.body), q.file)));
  
  /**
   * @swagger
   * /admin/sliders/{id}:
   *   delete:
   *     summary: Delete a slider
   *     tags: [Sliders]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *     responses:
   *       200:
   *         description: Slider deleted
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         id:
   *                           type: string
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   *       404:
   *         $ref: '#/components/responses/NotFound'
   */
  r.delete('/admin/sliders/:id', admin, run((q) => slider.remove(idOf(q))));

  // ═══════════════════════════════════════════════════════════════════════════
  // 3 + 7) ADMIN DASHBOARD AND POOJAS
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * @swagger
   * /admin/overview:
   *   get:
   *     summary: Admin dashboard overview
   *     tags: [Admin]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Dashboard stats
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         total_users: { type: integer }
   *                         total_gurujis: { type: integer }
   *                         total_bookings: { type: integer }
   *                         active_bookings: { type: integer }
   *                         revenue: { type: number }
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   */
  r.get('/admin/overview', admin, run(() => f.overview()));

  /**
   * @swagger
   * /admin/clients:
   *   get:
   *     summary: List all clients with search
   *     tags: [Admin]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: q
   *         schema:
   *           type: string
   *           maxLength: 60
   *         description: Search by name or phone
   *       - in: query
   *         name: page
   *         schema:
   *           type: integer
   *           minimum: 1
   *           default: 1
   *       - in: query
   *         name: limit
   *         schema:
   *           type: integer
   *           minimum: 1
   *           maximum: 100
   *           default: 20
   *     responses:
   *       200:
   *         description: Paginated client list
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         items:
   *                           type: array
   *                           items:
   *                             type: object
   *                             properties:
   *                               id: { type: string }
   *                               phone: { type: string }
   *                               full_name: { type: string }
   *                               full_name_mr: { type: string }
   *                               role: { type: string }
   *                         meta:
   *                           type: object
   *                           properties:
   *                             page: { type: integer }
   *                             limit: { type: integer }
   *                             total: { type: integer }
   *                             total_pages: { type: integer }
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   */
  r.get('/admin/clients', admin, run((q) => f.listClients(check(v.clientList, q.query))));

  /**
   * @swagger
   * /admin/clients/{id}:
   *   get:
   *     summary: Get client detail
   *     tags: [Admin]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *     responses:
   *       200:
   *         description: Client detail
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ApiResponse'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   *       404:
   *         $ref: '#/components/responses/NotFound'
   */
  r.get('/admin/clients/:id', admin, run((q) => f.getClient(idOf(q))));

  /**
   * @swagger
   * /admin/all-poojas:
   *   get:
   *     summary: List all poojas (admin view, including inactive)
   *     tags: [Admin]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: List of all poojas
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ApiResponse'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   */
 r.get('/admin/all-poojas', admin, run((q) => f.listAdminPoojas(q.query)));
 
  // ═══════════════════════════════════════════════════════════════════════════
  // 4) SEARCH
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * @swagger
   * /search:
   *   get:
   *     summary: Global search for users (Gurujis, poojas, localities)
   *     tags: [Search]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: q
   *         schema:
   *           type: string
   *           maxLength: 60
   *         description: Search query
   *     responses:
   *       200:
   *         description: Search results
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         gurujis:
   *                           type: array
   *                           items: { type: object }
   *                         poojas:
   *                           type: array
   *                           items: { type: object }
   *                         localities:
   *                           type: array
   *                           items: { type: object }
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   */
  r.get('/search', user, run((q) => f.globalSearch(check(v.search, q.query))));

  // ═══════════════════════════════════════════════════════════════════════════
  // 1) KYC PLAN CHOICES
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * @swagger
   * /guruji/kyc-plans:
   *   get:
   *     summary: Get available KYC plans for Guruji
   *     description: Returns FREE (3-month trial), BASIC, and FEATURED plan options with pricing
   *     tags: [KYC Plans]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Available KYC plans
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: array
   *                       items:
   *                         type: object
   *                         properties:
   *                           code:
   *                             type: string
   *                             enum: [FREE, BASIC, FEATURED]
   *                           name: { type: string }
   *                           price: { type: number }
   *                           duration_months: { type: integer }
   *                           features:
   *                             type: array
   *                             items: { type: string }
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   */
  r.get('/guruji/kyc-plans', guruji, run(() => f.kycPlans()));

  // ═══════════════════════════════════════════════════════════════════════════
  // 8 + 9) CALENDAR
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * @swagger
   * /guruji/availability/range:
   *   post:
   *     summary: Block a range of dates for Guruji
   *     description: Block multiple dates at once (e.g. 2nd to 6th unavailable). Optionally block a specific slot or FULL day.
   *     tags: [Calendar]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/BlockRangeBody'
   *     responses:
   *       201:
   *         description: Dates blocked
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         blocked:
   *                           type: integer
   *                           description: Number of dates blocked
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   */
  r.post('/guruji/availability/range', guruji, run((q) => f.addBlockRange(q.user._id, check(v.blockRange, q.body)), 201));

  /**
   * @swagger
   * /guruji/availability/range:
   *   delete:
   *     summary: Unblock a range of dates for Guruji
   *     tags: [Calendar]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: from
   *         required: true
   *         schema:
   *           type: string
   *         description: Start date (DD-MM-YYYY or YYYY-MM-DD)
   *       - in: query
   *         name: to
   *         required: true
   *         schema:
   *           type: string
   *         description: End date (DD-MM-YYYY or YYYY-MM-DD)
   *     responses:
   *       200:
   *         description: Dates unblocked
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         unblocked:
   *                           type: integer
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   */
  r.delete('/guruji/availability/range', guruji, run((q) => f.removeBlockRange(q.user._id, check(v.dateRange, q.query))));

  /**
   * @swagger
   * /guruji/calendar:
   *   get:
   *     summary: Get Guruji calendar for a month
   *     description: Returns blocked dates, bookings, and availability for the specified month
   *     tags: [Calendar]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: month
   *         required: true
   *         schema:
   *           type: string
   *           pattern: '^\d{4}-(0[1-9]|1[0-2])$'
   *           example: '2025-01'
   *         description: Month in YYYY-MM format
   *     responses:
   *       200:
   *         description: Calendar data
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         month:
   *                           type: string
   *                           example: '2025-01'
   *                         days:
   *                           type: array
   *                           items:
   *                             type: object
   *                             properties:
   *                               date: { type: string, example: '2025-01-15' }
   *                               blocked: { type: boolean }
   *                               slots:
   *                                 type: array
   *                                 items:
   *                                   type: object
   *                                   properties:
   *                                     slot:
   *                                       type: string
   *                                       enum: [MORNING, AFTERNOON, EVENING]
   *                                     status:
   *                                       type: string
   *                                       enum: [AVAILABLE, BOOKED, BLOCKED]
   *                                     booking_id: { type: string }
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   */
  r.get('/guruji/calendar', guruji, run((q) => f.calendarList(q.user._id, check(v.calendar, q.query).month)));

  // ═══════════════════════════════════════════════════════════════════════════
  // 10) REVIEW WITH IMAGES
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * @swagger
   * /bookings/{id}/review-with-images:
   *   post:
   *     summary: Review a booking with images
   *     description: Submit a rating (1-5), optional comment, and optional review images (multipart)
   *     tags: [Reviews]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *         description: Booking ID
   *     requestBody:
   *       required: true
   *       content:
   *         multipart/form-data:
   *           schema:
   *             $ref: '#/components/schemas/ReviewWithImagesBody'
   *     responses:
   *       200:
   *         description: Review submitted
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         id: { type: string }
   *                         status: { type: string }
   *                         review:
   *                           type: object
   *                           properties:
   *                             rating: { type: integer }
   *                             comment: { type: string }
   *                             images:
   *                               type: array
   *                               items: { type: string }
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   *       404:
   *         $ref: '#/components/responses/NotFound'
   */
  r.post('/bookings/:id/review-with-images', user, uploadReviewImages,
    run((q) => booking.reviewBooking(q.user, idOf(q), check(v.review, q.body), q.files)));

  // ═══════════════════════════════════════════════════════════════════════════
  // 12) BATCH BOOKINGS
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * @swagger
   * /bookings/batch:
   *   post:
   *     summary: Create multiple bookings in one call
   *     description: Create up to 10 bookings atomically. Each booking follows the same rules as POST /bookings.
   *     tags: [Bookings]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/BatchBookingBody'
   *     responses:
   *       201:
   *         description: Bookings created
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         bookings:
   *                           type: array
   *                           items: { type: object }
   *                         checkouts:
   *                           type: array
   *                           items: { type: object, nullable: true }
   *                           description: Payment checkout objects for online bookings (null for COD)
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   *       403:
   *         $ref: '#/components/responses/Forbidden'
   *       409:
   *         description: One or more slots already booked
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  r.post('/bookings/batch', user, run((q) => booking.createBookingBatch(q.user, check(v.batch, q.body)), 201));

  // ═══════════════════════════════════════════════════════════════════════════
  // 14-16) NOTIFICATIONS
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * @swagger
   * /notifications:
   *   get:
   *     summary: Get my notifications (paginated)
   *     tags: [Notifications]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: page
   *         schema:
   *           type: integer
   *           minimum: 1
   *           default: 1
   *       - in: query
   *         name: limit
   *         schema:
   *           type: integer
   *           minimum: 1
   *           maximum: 100
   *           default: 20
   *     responses:
   *       200:
   *         description: Paginated notifications
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         items:
   *                           type: array
   *                           items:
   *                             type: object
   *                             properties:
   *                               _id: { type: string }
   *                               title: { type: string }
   *                               body: { type: string }
   *                               data: { type: object }
   *                               read: { type: boolean }
   *                               createdAt: { type: string, format: date-time }
   *                         meta:
   *                           type: object
   *                           properties:
   *                             page: { type: integer }
   *                             limit: { type: integer }
   *                             total: { type: integer }
   *                             total_pages: { type: integer }
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   */
  r.get('/notifications', auth, run((q) => f.myNotifications(q.user._id, check(v.page, q.query))));

  /**
   * @swagger
   * /notifications/read:
   *   patch:
   *     summary: Mark all notifications as read
   *     tags: [Notifications]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: All notifications marked as read
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         modified:
   *                           type: integer
   *                           description: Number of notifications marked as read
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   */
  r.patch('/notifications/read', auth, run((q) => f.markRead(q.user._id)));

  /**
   * @swagger
   * /notifications/token:
   *   put:
   *     summary: Save or update FCM token for push notifications
   *     tags: [Notifications]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/FcmTokenBody'
   *     responses:
   *       200:
   *         description: FCM token saved
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ApiResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         fcm_token: { type: string }
   *       400:
   *         $ref: '#/components/responses/BadRequest'
   *       401:
   *         $ref: '#/components/responses/Unauthorized'
   */
  r.put('/notifications/token', auth, run((q) => f.saveFcmToken(q.user._id, check(v.fcmToken, q.body).fcm_token)));

  return r;
}