import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import mongoSanitize from 'express-mongo-sanitize';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import swaggerUi from 'swagger-ui-express';

import { env } from './config/env.js';
import routesV1 from './routes/v1/index.js';
import { errorHandler } from './middlewares/error.middleware.js';
import { notFound } from './middlewares/notFound.middleware.js';
import { PHOTO_DIR } from './services/storage.service.js';
import { baseUrlMiddleware } from './utils/baseUrl.js';
import { swaggerSpec } from './config/swagger.js';

export const app = express();

if (env.TRUST_PROXY) app.set('trust proxy', env.TRUST_PROXY);
app.use(baseUrlMiddleware);

// ── Helmet ────────────────────────────────────────────────────────────────
// 1. crossOriginResourcePolicy: 'cross-origin' → photos/sliders load cross-origin
// 2. contentSecurityPolicy: remove 'upgrade-insecure-requests' → Swagger assets
//    stay on HTTP when the docs are opened over HTTP (e.g. LAN IP 192.168.x.x)
// 3. crossOriginOpenerPolicy: false → silences the COOP warning on untrustworthy
//    origins (HTTP + non-localhost IP)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginOpenerPolicy: false,
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        'upgrade-insecure-requests': null,
      },
    },
  })
);

app.use(
  cors({
    origin: (origin, cb) => cb(null, !origin || env.corsOrigins.includes(origin)),
    credentials: true,
  })
);
app.use(compression());
app.use(
  express.json({
    limit: '1mb',
    // Razorpay webhook signatures are computed over the exact raw bytes
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use(mongoSanitize());
if (!env.isTest) app.use(morgan(env.isDev ? 'dev' : 'combined'));

// Public profile photos (KYC documents are NOT here, they are only served via signed links)
app.use('/uploads/photos', express.static(PHOTO_DIR, { index: false, maxAge: '7d', fallthrough: false }));

// ---------------------------------------------------------------------------
// Swagger (docs only). Mounted BEFORE the global rate limiter so that
// opening the docs page does not eat into the 120 req/min budget.
// ---------------------------------------------------------------------------
if (!env.isProd || env.SWAGGER_ENABLED) {
  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, {
      swaggerOptions: { persistAuthorization: true, displayRequestDuration: true },
      customSiteTitle: 'Pooja Booking API Docs',
    })
  );
  // Raw spec for codegen (Postman / openapi-generator / typed clients)
  app.get('/api-docs.json', (_req, res) => res.json(swaggerSpec));
}

app.use(
  rateLimit({
    windowMs: 60 * 1000,
    max: env.isTest ? 100000 : 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests. Please slow down' },
  })
);

app.get('/health', (_req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({ success: dbUp, uptime: process.uptime(), db: dbUp ? 'up' : 'down' });
});

app.use(env.API_PREFIX, routesV1);

app.use(notFound);
app.use(errorHandler);