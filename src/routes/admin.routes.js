import { Router } from 'express';
import * as c from '../controllers/admin.controller.js';
import { validate } from '../middlewares/validate.middleware.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';
import { ROLES } from '../config/constants.js';
import * as v from '../validators/admin.validator.js';
import * as m from '../validators/master.validator.js';

const router = Router();
router.use(authenticate, requireRole(ROLES.ADMIN));

router.get('/dashboard', c.dashboard);

router.get('/settings', c.getSettings);
router.patch('/settings', validate(v.updateSettingsSchema), c.updateSettings);

router.get('/gurujis', validate(v.listGurujisSchema), c.listGurujis);
router.get('/gurujis/:id', validate(v.gurujiIdSchema), c.getGuruji);
router.patch('/gurujis/:id/kyc', validate(v.kycDecisionSchema), c.decideKyc);

router.post('/poojas', validate(m.createPoojaSchema), c.createPooja);
router.patch('/poojas/:id', validate(m.updatePoojaSchema), c.updatePooja);
router.post('/localities', validate(m.createLocalitySchema), c.createLocality);
router.patch('/localities/:id', validate(m.updateLocalitySchema), c.updateLocality);

router.get('/bookings', validate(v.adminBookingsSchema), c.listBookings);
router.post('/bookings/:id/reassign', validate(v.reassignSchema), c.reassign);

export default router;
