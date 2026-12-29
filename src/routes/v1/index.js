import { Router } from 'express';
import authRoutes from '../auth.routes.js';
import userRoutes from '../user.routes.js';
import gurujiRoutes from '../guruji.routes.js';
import searchRoutes from '../search.routes.js';
import bookingRoutes from '../booking.routes.js';
import adminRoutes from '../admin.routes.js';
import featureRoutes from '../features.routes.js';
import { poojaRoutes, localityRoutes, configRoutes } from '../master.routes.js';
import { razorpayWebhook } from '../../controllers/booking.controller.js';
import { kycFile } from '../../controllers/file.controller.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/poojas', poojaRoutes);
router.use('/localities', localityRoutes);
router.use('/config', configRoutes);
router.use('/guruji', gurujiRoutes);
router.use('/gurujis', searchRoutes);
router.use('/bookings', bookingRoutes);
router.use('/admin', adminRoutes);

// ✅ Feature routes: /sliders, /admin/sliders, /admin/commissions,
//    /admin/gurujis/:id/commission, /admin/overview, /admin/clients,
//    /admin/all-poojas, /search, /guruji/kyc-plans,
//    /guruji/availability/range, /guruji/calendar,
//    /bookings/:id/review-with-images, /bookings/batch,
//    /notifications, /notifications/read, /notifications/token
router.use('/', featureRoutes());

router.post('/payments/razorpay/webhook', razorpayWebhook); // signature-verified, no login
router.get('/files/kyc/:name', kycFile); // signature-verified, no login

export default router;