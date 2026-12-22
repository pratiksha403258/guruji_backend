import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
// Tests DROP the database they connect to. Never let them touch the dev database (nashik_guruji).
process.env.MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/nashik_guruji_test_payments';
const { app } = await import('../src/app.js');
const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { env } = await import('../src/config/env.js');
const { Booking } = await import('../src/models/Booking.model.js');
const { GurujiProfile } = await import('../src/models/GurujiProfile.model.js');
const { Payment } = await import('../src/models/Payment.model.js');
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



// ---------------------------------------------------------------- payment method: ONLINE or COD
const verify = (u, id, body) => api('POST', `/bookings/${id}/verify-payment`, { token: u.token, body });
const accept = (g, id) => api('PATCH', `/bookings/${id}/status`, { token: g.token, body: { status: 'CONFIRMED' } });
// create + choose COD on the payment screen (the normal way to pay later)
const bookCod = async (u, over) => {
  const b = await api('POST', '/bookings', { token: u.token, body: bookBody(S.g, over) });
  if (b.status !== 201) return b;
  const r = await verify(u, b.data.booking.id, { payment_method: 'COD' });
  return { status: r.status, data: { booking: r.data, checkout: null } };
};
const getB = (u, id) => api('GET', `/bookings/${id}`, { token: u.token });

const S = {};
// start every test without leftover unpaid locks from the previous test
beforeEach(async () => {
  await Booking.updateMany({ status: 'PENDING_PAYMENT' }, { $set: { status: 'EXPIRED', slot_active: false } });
});

test('setup', async () => {
  S.g = await onboardGuruji('9100000101', 'Pt. Payment Method');
  await approve(S.g.id);
  S.u = await login('9200000101', 'USER');
});

test('verify-payment with COD: nothing is charged, the request goes to the Guruji, Guruji can accept', async () => {
  const b = await api('POST', '/bookings', { token: S.u.token, body: bookBody(S.g, { slot: 'MORNING' }) });
  assert.equal(b.status, 201);
  assert.equal(b.data.booking.status, 'PENDING_PAYMENT');
  assert.equal(b.data.booking.payment.method, 'ONLINE', 'default until the family chooses');
  assert.equal(b.data.checkout.amount, 12900);
  const id = b.data.booking.id;

  const cod = await verify(S.u, id, { payment_method: 'COD' });
  assert.equal(cod.status, 200, JSON.stringify(cod));
  assert.equal(cod.data.status, 'AWAITING_GURUJI');
  assert.equal(cod.data.payment.method, 'COD');
  assert.equal(cod.data.payment.status, 'COD_PENDING');
  assert.equal(cod.data.payment.refunded_amount, 0);
  const ps = cod.data.price_snapshot;
  assert.deepEqual(
    { a: ps.advance_token, f: ps.convenience_fee, p: ps.pay_online, bal: ps.balance_due, d: ps.dakshina },
    { a: 0, f: 0, p: 0, bal: 2600, d: 2600 },
    'the whole dakshina is paid to the Guruji'
  );
  assert.ok(cod.data.accept_expires_at);

  // the unused gateway order is closed, and exactly one COD audit row exists
  const rows = await Payment.find({ booking_id: id }).lean();
  assert.equal(rows.find((r) => r.type === 'ORDER').status, 'CANCELLED');
  assert.equal(rows.filter((r) => r.provider === 'cod').length, 1);
  assert.equal(rows.filter((r) => r.provider === 'cod')[0].amount, 2600);

  // double tap is harmless
  const again = await verify(S.u, id, { payment_method: 'COD' });
  assert.equal(again.status, 200);
  assert.equal(await Payment.countDocuments({ booking_id: id, provider: 'cod' }), 1);

  // Guruji sees it (with the method, so he knows to collect cash), accepts it
  const gv = await getB(S.g, id);
  assert.equal(gv.status, 200);
  assert.equal(gv.data.payment.method, 'COD');
  assert.equal(gv.data.price_snapshot.balance_due, 2600);
  const acc = await accept(S.g, id);
  assert.equal(acc.data.status, 'CONFIRMED');
  assert.equal(acc.data.payment.method, 'COD');

  // list shows the method
  const list = await api('GET', '/bookings', { token: S.u.token });
  assert.equal(list.data.items.find((i) => i.id === id).payment_method, 'COD');
});

test('verify-payment with ONLINE still works (explicit method, and the old body without payment_method)', async () => {
  const b = await api('POST', '/bookings', { token: S.u.token, body: bookBody(S.g, { slot: 'AFTERNOON' }) });
  const ok = await verify(S.u, b.data.booking.id, {
    payment_method: 'ONLINE', razorpay_order_id: b.data.checkout.order_id, razorpay_payment_id: 'pay_a', razorpay_signature: 'mock_signature',
  });
  assert.equal(ok.status, 200, JSON.stringify(ok));
  assert.equal(ok.data.status, 'AWAITING_GURUJI');
  assert.equal(ok.data.payment.method, 'ONLINE');
  assert.equal(ok.data.payment.status, 'PAID');
  assert.equal(ok.data.price_snapshot.pay_online, 129);

  const b2 = await api('POST', '/bookings', { token: S.u.token, body: bookBody(S.g, { slot: 'EVENING' }) });
  const legacy = await pay(S.u, b2.data); // old app: only the three razorpay_* fields
  assert.equal(legacy.status, 200, JSON.stringify(legacy));
  assert.equal(legacy.data.payment.method, 'ONLINE');
});

test('verify-payment validation: method required, online needs all razorpay fields, bad method refused', async () => {
  const b = await api('POST', '/bookings', { token: S.u.token, body: bookBody(S.g, { date: addDays(DATE, 1) }) });
  const id = b.data.booking.id;
  const none = await verify(S.u, id, {});
  assert.equal(none.status, 400);
  assert.ok(none.errors.payment_method);
  const partial = await verify(S.u, id, { payment_method: 'ONLINE', razorpay_order_id: b.data.checkout.order_id });
  assert.equal(partial.status, 400);
  assert.ok(partial.errors.razorpay_payment_id && partial.errors.razorpay_signature);
  assert.equal((await verify(S.u, id, { payment_method: 'bitcoin' })).status, 400);
  assert.equal((await getB(S.u, id)).data.status, 'PENDING_PAYMENT', 'a refused call changes nothing');
  assert.equal((await verify(S.u, id, { payment_method: 'COD' })).status, 200);
});

test('nobody else can pick the payment method of my booking', async () => {
  const b = await api('POST', '/bookings', { token: S.u.token, body: bookBody(S.g, { date: addDays(DATE, 2) }) });
  const other = await login('9200000102', 'USER');
  assert.equal((await verify(other, b.data.booking.id, { payment_method: 'COD' })).status, 404);
  assert.equal((await getB(S.u, b.data.booking.id)).data.status, 'PENDING_PAYMENT');
});

test('PAY LATER: nothing is requested. COD on the payment screen, and the legacy pay_advance=false, both skip the gateway', async () => {
  const date = addDays(DATE, 3);
  // legacy: create with pay_advance=false, no checkout at all
  const legacy = await api('POST', '/bookings', { token: S.u.token, body: bookBody(S.g, { date, slot: 'MORNING', pay_advance: false }) });
  assert.equal(legacy.status, 201, JSON.stringify(legacy));
  assert.equal(legacy.data.checkout, null, 'no Razorpay order, nothing to pay');
  assert.equal(legacy.data.booking.status, 'AWAITING_GURUJI');
  assert.equal(legacy.data.booking.payment.method, 'COD');
  assert.equal(legacy.data.booking.price_snapshot.pay_online, 0);
  assert.equal(await Payment.countDocuments({ booking_id: legacy.data.booking.id, type: 'ORDER' }), 0);

  // normal: choose COD on verify-payment
  const b = await bookCod(S.u, { date, slot: 'AFTERNOON' });
  assert.equal(b.status, 200, JSON.stringify(b));
  assert.equal(b.data.booking.status, 'AWAITING_GURUJI');
  assert.equal(b.data.booking.payment.method, 'COD');
  assert.equal(b.data.booking.price_snapshot.advance_token, 0);
  assert.equal(b.data.booking.price_snapshot.pay_online, 0);
});

test('create booking does not take a payment method: it always starts as an online booking', async () => {
  const date = addDays(DATE, 4);
  const plain = await api('POST', '/bookings', { token: S.u.token, body: bookBody(S.g, { date, slot: 'MORNING' }) });
  assert.equal(plain.data.checkout.amount, 12900);
  assert.equal(plain.data.booking.status, 'PENDING_PAYMENT');
  // a payment_method sent on create is ignored: nothing is charged and nothing is skipped until verify-payment
  const ignored = await api('POST', '/bookings', { token: S.u.token, body: bookBody(S.g, { date, slot: 'AFTERNOON', payment_method: 'COD' }) });
  assert.equal(ignored.status, 201);
  assert.equal(ignored.data.booking.status, 'PENDING_PAYMENT');
  assert.equal(ignored.data.checkout.amount, 12900);
});

test('COD after the slot hold expired is refused (no revive), and COD after paying online is refused', async () => {
  const date = addDays(DATE, 5);
  const late = await api('POST', '/bookings', { token: S.u.token, body: bookBody(S.g, { date, slot: 'MORNING' }) });
  await Booking.updateOne({ _id: late.data.booking.id }, { $set: { lock_expires_at: new Date(Date.now() - 1000) } });
  const r = await verify(S.u, late.data.booking.id, { payment_method: 'COD' });
  assert.equal(r.status, 409);
  assert.equal((await Booking.findById(late.data.booking.id)).status, 'PENDING_PAYMENT', 'hold is untouched by the refusal');

  const paid = await api('POST', '/bookings', { token: S.u.token, body: bookBody(S.g, { date, slot: 'AFTERNOON' }) });
  assert.equal((await pay(S.u, paid.data)).status, 200);
  assert.equal((await verify(S.u, paid.data.booking.id, { payment_method: 'COD' })).status, 409);
  assert.equal((await getB(S.u, paid.data.booking.id)).data.payment.method, 'ONLINE');
});

test('money captured for an order AFTER the family chose COD is refunded, via app callback and via webhook, once', async () => {
  const date = addDays(DATE, 6);
  const b = await api('POST', '/bookings', { token: S.u.token, body: bookBody(S.g, { date }) });
  const id = b.data.booking.id;
  assert.equal((await verify(S.u, id, { payment_method: 'COD' })).status, 200);

  // (a) the app still reports a successful online payment: refused and refunded
  const stray = await pay(S.u, b.data);
  assert.equal(stray.status, 409);
  assert.equal(await Payment.countDocuments({ booking_id: id, type: 'REFUND', status: 'REFUNDED', payment_id: 'pay_mock_1' }), 1);
  assert.equal(await pay(S.u, b.data).then((r) => r.status), 409);
  assert.equal(await Payment.countDocuments({ booking_id: id, type: 'REFUND', payment_id: 'pay_mock_1' }), 1, 'refunded once only');

  // (b) the Razorpay webhook for another capture of the same order
  const evt = { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_wh_cod', order_id: b.data.checkout.order_id, amount: 12900 } } } };
  assert.equal((await api('POST', '/payments/razorpay/webhook', { body: evt })).status, 200);
  assert.equal((await api('POST', '/payments/razorpay/webhook', { body: evt })).status, 200); // Razorpay retries
  const refunds = await Payment.find({ booking_id: id, type: 'REFUND', payment_id: 'pay_wh_cod' }).lean();
  assert.equal(refunds.length, 1);
  assert.equal(refunds[0].amount, 129);

  const after = await Booking.findById(id);
  assert.equal(after.status, 'AWAITING_GURUJI', 'the booking itself is untouched');
  assert.equal(after.payment.method, 'COD');
});

test('cancelling / denying a COD booking: no refund, payment closed, slot freed', async () => {
  const date = addDays(DATE, 7);
  // user cancels while waiting for the Guruji
  const a = await bookCod(S.u, { date, slot: 'MORNING' });
  const ca = await api('POST', `/bookings/${a.data.booking.id}/cancel`, { token: S.u.token, body: { reason: 'changed my mind' } });
  assert.equal(ca.status, 200, JSON.stringify(ca));
  assert.equal(ca.data.status, 'CANCELLED_BY_USER');
  assert.equal(ca.data.payment.refunded_amount, 0);
  assert.equal(ca.data.payment.status, 'FAILED');
  assert.equal(await Payment.countDocuments({ booking_id: a.data.booking.id, type: 'REFUND' }), 0);
  // slot is free again
  const again = await bookCod(S.u, { date, slot: 'MORNING' });
  assert.equal(again.status, 200);

  // Guruji denies
  const den = await api('PATCH', `/bookings/${again.data.booking.id}/status`, { token: S.g.token, body: { status: 'DENIED', reason: 'busy' } });
  assert.equal(den.status, 200);
  assert.equal(den.data.status, 'DENIED');
  assert.equal(den.data.payment.status, 'FAILED');

  // late cancel of a CONFIRMED COD booking: the Guruji gets no "compensation" because no token was ever paid
  const c = await bookCod(S.u, { date, slot: 'EVENING' });
  await accept(S.g, c.data.booking.id);
  await Booking.updateOne({ _id: c.data.booking.id }, { $set: { date: todayIST() } });
  const cc = await api('POST', `/bookings/${c.data.booking.id}/cancel`, { token: S.u.token });
  assert.equal(cc.status, 200);
  assert.equal((await Booking.findById(c.data.booking.id)).guruji_compensation, 0);
});

test('unaccepted COD booking expires: nothing to refund, status closes cleanly', async () => {
  const { expireUnaccepted } = await import('../src/services/booking.service.js');
  const date = addDays(DATE, 8);
  const b = await bookCod(S.u, { date });
  await Booking.updateOne({ _id: b.data.booking.id }, { $set: { accept_expires_at: new Date(Date.now() - 1000) } });
  assert.ok((await expireUnaccepted()) >= 1);
  const rec = await Booking.findById(b.data.booking.id);
  assert.equal(rec.status, 'NOT_ACCEPTED');
  assert.equal(rec.payment.status, 'FAILED');
  assert.equal(rec.slot_active, false);
  assert.equal(await Payment.countDocuments({ booking_id: b.data.booking.id, type: 'REFUND' }), 0);
});

test('admin booking list shows the payment method', async () => {
  const all = await api('GET', '/admin/bookings?limit=50', { token: admin.token });
  assert.equal(all.status, 200);
  assert.ok(all.data.items.some((i) => i.payment.method === 'COD'));
  assert.ok(all.data.items.some((i) => i.payment.method === 'ONLINE'));
});

test('on verify-payment the app can spell cash on delivery any way it likes; unknown words are refused', async () => {
  const date = addDays(DATE, 9);
  const words = ['cash_on_delivery', 'Cash On Delivery', 'cod', 'CASH', 'pay-later'];
  const slots = ['MORNING', 'AFTERNOON', 'EVENING'];
  for (let i = 0; i < words.length; i++) {
    const b = await api('POST', '/bookings', { token: S.u.token, body: bookBody(S.g, { date: addDays(date, i < 3 ? 0 : 1), slot: slots[i % 3] }) });
    const r = await verify(S.u, b.data.booking.id, { payment_method: words[i] });
    assert.equal(r.status, 200, JSON.stringify(r));
    assert.equal(r.data.payment.method, 'COD');
    assert.equal(r.data.payment.status, 'COD_PENDING');
  }
  // an online spelling maps to ONLINE
  const o = await api('POST', '/bookings', { token: S.u.token, body: bookBody(S.g, { date: addDays(DATE, 11) }) });
  const ok = await verify(S.u, o.data.booking.id, {
    payment_method: 'razorpay', razorpay_order_id: o.data.checkout.order_id, razorpay_payment_id: 'pay_sp', razorpay_signature: 'mock_signature',
  });
  assert.equal(ok.status, 200, JSON.stringify(ok));
  assert.equal(ok.data.payment.method, 'ONLINE');
  // nonsense is still refused
  const n = await api('POST', '/bookings', { token: S.u.token, body: bookBody(S.g, { date: addDays(DATE, 12) }) });
  const bad = await verify(S.u, n.data.booking.id, { payment_method: 'bitcoin' });
  assert.equal(bad.status, 400);
  assert.ok(bad.errors.payment_method);
});