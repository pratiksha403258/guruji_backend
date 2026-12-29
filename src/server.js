import http from 'http';
import { app } from './app.js';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { startMarathiNamesJob } from './jobs/fillMarathiNames.js';
import { startSlotReleaseJob } from './jobs/slotRelease.job.js';

async function bootstrap() {
  await connectDB();
  startMarathiNamesJob();
  const stopJob = startSlotReleaseJob();

  const server = http.createServer(app);
  server.listen(env.PORT, () => {
    console.log(`Server running on http://localhost:${env.PORT}${env.API_PREFIX}  [${env.NODE_ENV}]`);
    if (!env.isProd || env.SWAGGER_ENABLED) {
      console.log(`Swagger docs:  http://localhost:${env.PORT}/api-docs`);
      console.log(`OpenAPI JSON:  http://localhost:${env.PORT}/api-docs.json`);
    }
    console.log(`OTP: ${env.OTP_MODE}${env.OTP_MODE === 'static' ? ` (fixed OTP ${env.STATIC_OTP})` : ''} | Payments: ${env.PAYMENT_MODE}`);
  });

  let closing = false;
  const shutdown = async (signal) => {
    if (closing) return;
    closing = true;
    console.log(`\n${signal} received, shutting down...`);
    stopJob();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (err) => console.error('unhandledRejection', err));
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});