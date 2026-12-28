// src/config/firebase.js
import './env.js'; // loads .env
import fs from 'fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';

let messaging = null;
const file = process.env.FIREBASE_SERVICE_ACCOUNT;

if (file) {
  try {
    initializeApp({ credential: cert(JSON.parse(fs.readFileSync(file, 'utf8'))) });
    messaging = getMessaging();
    console.log('Push: Firebase ready');
  } catch (err) {
    console.error('Push: Firebase init failed:', err.message);
  }
} else {
  console.warn('Push: FIREBASE_SERVICE_ACCOUNT not set, notifications are only logged');
}

export { messaging };