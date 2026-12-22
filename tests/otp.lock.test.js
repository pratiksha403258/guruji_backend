import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
// Tests DROP the database they connect to. Never let them touch the dev database (nashik_guruji).
process.env.MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/nashik_guruji_test';
const { app } = await import('../src/app.js');
const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { env } = await import('../src/config/env.js');
const { Booking } = await import('../src/models/Booking.model.js');
const { GurujiProfile } = await import('../src/models/GurujiProfile.model.js');
const { releaseExpiredLocks } = await import('../src/services/booking.service.js');
const { todayIST, addDays } = await import('../src/utils/date.js');

let server, base;
const P = env.API_PREFIX;

const api = async (method, path, { token, body, form } = {}) => {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${base}${P}${path}`, { method, headers, body: payload });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, ...json };
};

const login = async (phone, role) => {
  const s = await api('POST', '/auth/send-otp', { body: { phone, role } });
  assert.equal(s.status, 200, JSON.stringify(s));
  const v = await api('POST', '/auth/verify-otp', { body: { phone, otp: '1234', role } });
  assert.equal(v.status, 200, JSON.stringify(v));
  return { token: v.data.access_token, refresh: v.data.refresh_token, id: v.data.user.id, data: v.data };
};

const JPG = () => new Blob([Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200)])], { type: 'image/jpeg' });
const PDF = () => new Blob([Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(200)])], { type: 'application/pdf' });

let admin, localities, poojas;
const DATE = addDays(todayIST(), 5);

async function onboardGuruji(phone, name, { fee = 2100 } = {}) {
  const g = await login(phone, 'GURUJI');
  const form = new FormData();
  form.append('full_name', name);
  form.append('bio_en', 'Experienced pandit from Nashik');
  form.append('experience_years', '12');
  form.append('pathshala_name', 'Panchavati Vedic Pathshala');
  form.append('education', JSON.stringify([{ degree: 'Karmakand Visharad', institute: 'Pune Vedic Sansthan', year: 2012 }]));
  form.append('languages', JSON.stringify(['Marathi', 'Hindi', 'Sanskrit']));
  form.append('specializations', JSON.stringify(['Vastu', 'Rudrabhishek']));
  form.append('service_locality_ids', JSON.stringify([localities[0]._id, localities[1]._id]));
  form.append('photo', JPG(), 'me.jpg');
  const prof = await api('PUT', '/guruji/profile', { token: g.token, form });
  assert.equal(prof.status, 200, JSON.stringify(prof));

  const kyc = new FormData();
  kyc.append('aadhaar', JPG(), 'aadhaar.jpg');
  kyc.append('certificates', PDF(), 'cert.pdf');
  const k = await api('POST', '/guruji/kyc', { token: g.token, form: kyc });
  assert.equal(k.status, 200, JSON.stringify(k));
  assert.equal(k.data.profile_completion, 'PENDING_KYC');

  for (const p of poojas.slice(0, 2)) {
    const r = await api('PUT', `/guruji/poojas/${p._id}`, {
      token: g.token,
      body: { fee_without_samagri: fee, fee_with_samagri: fee + 500, duration_min: 90 },
    });
    assert.equal(r.status, 200, JSON.stringify(r));
  }
  return g;
}
const approve = (id) => api('PATCH', `/admin/gurujis/${id}/kyc`, { token: admin.token, body: { status: 'VERIFIED' } });

const bookBody = (g, over = {}) => ({
  guruji_id: g.id,
  pooja_id: poojas[0]._id,
  locality_id: localities[0]._id,
  date: DATE,
  slot: 'MORNING',
  with_samagri: true,
  address: { line: 'Flat 4, Shivkrupa Apartments, Panchavati', pincode: '422003' },
  ...over,
});
const pay = (u, b) =>
  api('POST', `/bookings/${b.booking.id}/verify-payment`, {
    token: u.token,
    body: { razorpay_order_id: b.checkout.order_id, razorpay_payment_id: 'pay_mock_1', razorpay_signature: 'mock_signature' },
  });

before(async () => {
  await connectDB();
  await mongoose.connection.dropDatabase();
  await mongoose.syncIndexes();
  execSync('node scripts/seed.js', { env: process.env, stdio: 'ignore' });
  await new Promise((r) => {
    server = app.listen(0, r);
  });
  base = `http://127.0.0.1:${server.address().port}`;
  admin = await login('9999999999', 'ADMIN');
  localities = (await api('GET', '/localities')).data;
  poojas = (await api('GET', '/poojas')).data;
});

after(async () => {
  server?.close();
  await disconnectDB();
});


const S = {};
const addr = { line: 'Flat 4, Shivkrupa Apartments, Panchavati', pincode: '422003', lat: 20.0059, lng: 73.7897 };
const wrongOf = (otp) => (otp === '0000' ? '1111' : '0000');

test('setup: confirmed booking, Guruji arrived, customer has the OTP', async () => {
  S.g = await onboardGuruji('9100000031', 'Pt. Lock'); await approve(S.g.id);
  S.u = await login('9200000031', 'USER');
  const b = await api('POST', '/bookings', { token: S.u.token, body: { ...bookBody(S.g), address: addr } });
  S.id = b.data.booking.id; await pay(S.u, b.data);
  await api('PATCH', `/bookings/${S.id}/status`, { token: S.g.token, body: { status: 'CONFIRMED' } });
  await api('POST', `/bookings/${S.id}/arrived`, { token: S.g.token, body: { arrived: true } });
  S.otp = (await api('GET', `/bookings/${S.id}/otp`, { token: S.u.token })).data.start_otp;
  assert.match(S.otp, /^\d{4}$/);
});

test('5 wrong -> countdown, then 429 with retry info; correct OTP also refused while locked', async () => {
  const left = [];
  for (let i = 1; i <= 4; i++) { const r = await api('POST', `/bookings/${S.id}/start`, { token: S.g.token, body: { otp: wrongOf(S.otp) } }); left.push(`${r.status}:${r.message}`); }
  console.log('   tries 1-4  ->', left.join(' | '));
  const fifth = await api('POST', `/bookings/${S.id}/start`, { token: S.g.token, body: { otp: wrongOf(S.otp) } });
  console.log('   try 5      ->', fifth.status, fifth.message, JSON.stringify(fifth.errors || {}));
  assert.equal(fifth.status, 429);
  const right = await api('POST', `/bookings/${S.id}/start`, { token: S.g.token, body: { otp: S.otp } });
  console.log('   right OTP while locked ->', right.status);
  assert.equal(right.status, 429);
  const db = await Booking.findById(S.id).select('+start_otp').lean();
  assert.equal(db.start_otp, S.otp, 'OTP not overwritten when the lock STARTS');
  console.log('   locked_until in', Math.round((new Date(db.start_locked_until) - Date.now()) / 1000), 's, attempts =', db.start_attempts);
});

test('cooldown over: attempts reset BEFORE the check, same OTP still works, no re-lock', async () => {
  await Booking.updateOne({ _id: S.id }, { $set: { start_locked_until: new Date(Date.now() - 1000) } });
  // first a WRONG try after the cooldown: must count as attempt 1 (not re-lock because attempts were at max)
  const w = await api('POST', `/bookings/${S.id}/start`, { token: S.g.token, body: { otp: wrongOf(S.otp) } });
  console.log('   wrong after cooldown ->', w.status, w.message);
  assert.equal(w.status, 400);
  assert.match(w.message, /4 attempt/);
  const db = await Booking.findById(S.id).select('+start_otp').lean();
  assert.equal(db.start_otp, S.otp, 'OTP unchanged by the cooldown');
  assert.equal(db.start_attempts, 1);
  assert.equal(db.start_locked_until, null);
});

test('it can lock AGAIN after 5 more wrong tries (429 only while the lock is in the future)', async () => {
  for (let i = 0; i < 3; i++) await api('POST', `/bookings/${S.id}/start`, { token: S.g.token, body: { otp: wrongOf(S.otp) } });
  const last = await api('POST', `/bookings/${S.id}/start`, { token: S.g.token, body: { otp: wrongOf(S.otp) } });
  console.log('   5th wrong of the new round ->', last.status);
  assert.equal(last.status, 429);
  await Booking.updateOne({ _id: S.id }, { $set: { start_locked_until: new Date(Date.now() - 1000) } });
});

test('legacy booking stuck at attempts=5 with NO lock time is healed (no instant re-lock)', async () => {
  await Booking.updateOne({ _id: S.id }, { $set: { start_attempts: 5, start_locked_until: null } });
  const w = await api('POST', `/bookings/${S.id}/start`, { token: S.g.token, body: { otp: wrongOf(S.otp) } });
  console.log('   stuck-at-max booking, wrong try ->', w.status, w.message);
  assert.equal(w.status, 400);
  assert.match(w.message, /4 attempt/);
});

test('correct OTP works after the cooldown, even with spaces around it', async () => {
  const o = await api('GET', `/bookings/${S.id}/otp`, { token: S.u.token });
  assert.equal(o.data.start_otp, S.otp, 'family still sees the same OTP');
  const r = await api('POST', `/bookings/${S.id}/start`, { token: S.g.token, body: { otp: ` ${S.otp} ` } });
  console.log('   start with " otp " (spaces) ->', r.status, r.data && r.data.status);
  assert.equal(r.status, 200);
  assert.equal(r.data.status, 'STARTED');
});