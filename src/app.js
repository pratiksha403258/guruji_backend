// import express from 'express';
// import cors from 'cors';
// import helmet from 'helmet';
// import morgan from 'morgan';
// import compression from 'compression';
// import cookieParser from 'cookie-parser';
// import mongoSanitize from 'express-mongo-sanitize';
// import rateLimit from 'express-rate-limit';
// import mongoose from 'mongoose';

// import { env } from './config/env.js';
// import routesV1 from './routes/v1/index.js';
// import { errorHandler } from './middlewares/error.middleware.js';
// import { notFound } from './middlewares/notFound.middleware.js';
// import { PHOTO_DIR } from './services/storage.service.js';

// export const app = express();

// if (env.TRUST_PROXY) app.set('trust proxy', env.TRUST_PROXY);

// app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); 
// app.use(
//   cors({
//     origin: (origin, cb) => cb(null, !origin || env.corsOrigins.includes(origin)), 
//     credentials: true,
//   })
// );
// app.use(compression());
// app.use(
//   express.json({
//     limit: '1mb',
//     // Razorpay webhook signatures are computed over the exact raw bytes
//     verify: (req, _res, buf) => {
//       req.rawBody = buf;
//     },
//   })
// );
// app.use(express.urlencoded({ extended: true, limit: '1mb' }));
// app.use(cookieParser());
// app.use(mongoSanitize());
// if (!env.isTest) app.use(morgan(env.isDev ? 'dev' : 'combined'));

// // Public profile photos (KYC documents are NOT here, they are only served via signed links)
// app.use('/uploads/photos', express.static(PHOTO_DIR, { index: false, maxAge: '7d', fallthrough: false }));

// app.use(
//   rateLimit({
//     windowMs: 60 * 1000,
//     max: env.isTest ? 100000 : 120,
//     standardHeaders: true,
//     legacyHeaders: false,
//     message: { success: false, message: 'Too many requests. Please slow down' },
//   })
// );

// app.get('/health', (_req, res) => {
//   const dbUp = mongoose.connection.readyState === 1;
//   res.status(dbUp ? 200 : 503).json({ success: dbUp, uptime: process.uptime(), db: dbUp ? 'up' : 'down' });
// });

// app.use(env.API_PREFIX, routesV1);

// app.use(notFound);
// app.use(errorHandler);





import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import mongoSanitize from 'express-mongo-sanitize';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';

import { env } from './config/env.js';
import routesV1 from './routes/v1/index.js';
import { errorHandler } from './middlewares/error.middleware.js';
import { notFound } from './middlewares/notFound.middleware.js';
import { PHOTO_DIR } from './services/storage.service.js';
import { baseUrlMiddleware } from './utils/baseUrl.js';

export const app = express();

if (env.TRUST_PROXY) app.set('trust proxy', env.TRUST_PROXY);
app.use(baseUrlMiddleware); // links in responses use the address the client called (unless PUBLIC_BASE_URL is set)

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); 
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