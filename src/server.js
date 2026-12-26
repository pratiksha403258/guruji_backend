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

bootstrap();


// import http from 'http';
// import { app } from './app.js';
// import { env } from './config/env.js';
// import { connectDB, disconnectDB } from './config/db.js';
// import { startMarathiNamesJob } from './jobs/fillMarathiNames.js';
// import { startSlotReleaseJob } from './jobs/slotRelease.job.js';

// async function bootstrap() {
//   let stopJob = null;
//   let server = null;

//   try {
//     console.log('STEP 1: Connecting to MongoDB...');
//     await connectDB();
//     console.log('STEP 1 SUCCESS: MongoDB connected.');

//     console.log('STEP 2: Starting Marathi names job...');
//     startMarathiNamesJob();
//     console.log('STEP 2 SUCCESS.');

//     console.log('STEP 3: Starting slot release job...');
//     stopJob = startSlotReleaseJob();
//     console.log('STEP 3 SUCCESS.');

//     console.log('STEP 4: Creating HTTP server...');
//     server = http.createServer(app);

//     server.on('error', (err) => {
//       console.error('SERVER ERROR:', err);
//     });

//     server.listen(env.PORT, () => {
//       console.log('===================================');
//       console.log(`Server running on http://localhost:${env.PORT}${env.API_PREFIX}`);
//       console.log(`Environment: ${env.NODE_ENV}`);
//       console.log(`OTP Mode: ${env.OTP_MODE}`);
//       console.log(`Payment Mode: ${env.PAYMENT_MODE}`);
//       console.log('===================================');
//     });

//     let closing = false;

//     const shutdown = async (signal) => {
//       if (closing) return;
//       closing = true;

//       console.log(`\n${signal} received. Shutting down...`);

//       if (stopJob) stopJob();

//       server.close(async () => {
//         try {
//           await disconnectDB();
//           console.log('MongoDB disconnected.');
//           process.exit(0);
//         } catch (err) {
//           console.error('Shutdown error:', err);
//           process.exit(1);
//         }
//       });

//       setTimeout(() => process.exit(1), 10000).unref();
//     };

//     process.on('SIGINT', () => shutdown('SIGINT'));
//     process.on('SIGTERM', () => shutdown('SIGTERM'));

//   } catch (error) {
//     console.error('SERVER STARTUP FAILED:');
//     console.error(error);
//     process.exit(1);
//   }
// }

// process.on('unhandledRejection', (error) => {
//   console.error('Unhandled rejection:', error);
// });

// bootstrap().catch((error) => {
//   console.error('Bootstrap error:', error);
//   process.exit(1);
// });
