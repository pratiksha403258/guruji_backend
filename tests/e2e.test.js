
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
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

// ---------------------------------------------------------------- auth
test('master data is public and seeded', async () => {
  assert.ok(localities.length >= 8 && poojas.length >= 9);
  const cfg = await api('GET', '/config');
  assert.equal(cfg.data.advance_token, 100);
  assert.equal(cfg.data.is_subscription_enabled, false);
});

test('nobody can register as ADMIN; role mismatch is refused', async () => {
  const r = await api('POST', '/auth/send-otp', { body: { phone: '9000000001', role: 'ADMIN' } });
  assert.equal(r.status, 403);
  await login('9000000002', 'USER');
  const wrong = await api('POST', '/auth/send-otp', { body: { phone: '9000000002', role: 'GURUJI' } });
  assert.equal(wrong.status, 200); // OTP is sent, but login must fail on role conflict
  const v = await api('POST', '/auth/verify-otp', { body: { phone: '9000000002', otp: '1234', role: 'GURUJI' } });
  assert.equal(v.status, 409);
});

test('refresh rotation works and a reused token kills the session', async () => {
  const u = await login('9000000003', 'USER');
  const r1 = await api('POST', '/auth/refresh', { body: { refresh_token: u.refresh } });
  assert.equal(r1.status, 200);
  const reuse = await api('POST', '/auth/refresh', { body: { refresh_token: u.refresh } });
  assert.equal(reuse.status, 401);
  const r2 = await api('POST', '/auth/refresh', { body: { refresh_token: r1.data.refresh_token } });
  assert.equal(r2.status, 401); // the whole family was revoked
});

test('wrong OTP and protected routes', async () => {
  await api('POST', '/auth/send-otp', { body: { phone: '9000000004', role: 'USER' } });
  const bad = await api('POST', '/auth/verify-otp', { body: { phone: '9000000004', otp: '9999', role: 'USER' } });
  assert.equal(bad.status, 400);
  assert.equal((await api('GET', '/auth/me')).status, 401);
  const u = await login('9000000005', 'USER');
  assert.equal((await api('GET', '/admin/dashboard', { token: u.token })).status, 403);
  assert.equal((await api('GET', '/guruji/me', { token: u.token })).status, 403);
});

// ---------------------------------------------------------------- registration
test('client registration is just name + language', async () => {
  const u = await login('9000000010', 'USER');
  assert.equal(u.data.profile_completion, 'INCOMPLETE');
  const r = await api('PATCH', '/users/me', { token: u.token, body: { full_name: 'Rohan Patil', pref_lang: 'mr' } });
  assert.equal(r.status, 200);
  assert.equal(r.data.profile_completion, 'COMPLETE');
  const me = await api('GET', '/auth/me', { token: u.token });
  assert.equal(me.data.full_name, 'Rohan Patil');
});

test('guruji onboarding: profile, KYC, poojas, admin approval, signed KYC links', async () => {
  const g = await login('9100000001', 'GURUJI');
  assert.equal(g.data.profile_completion, 'INCOMPLETE');

  // profile without a photo is refused
  const noPhoto = new FormData();
  noPhoto.append('full_name', 'Test');
  const bad = await api('PUT', '/guruji/profile', { token: g.token, form: noPhoto });
  assert.equal(bad.status, 400);

  // a fake image (wrong magic bytes) is refused
  const fake = new FormData();
  fake.append('aadhaar', new Blob([Buffer.from('not an image at all')], { type: 'image/jpeg' }), 'x.jpg');
  assert.equal((await api('POST', '/guruji/kyc', { token: g.token, form: fake })).status, 400);

  const full = await onboardGuruji('9100000002', 'Pt. Sharad Joshi');
  const state = await api('GET', '/guruji/me', { token: full.token });
  assert.deepEqual(state.data.steps, { profile_saved: true, kyc_uploaded: true, poojas_added: true });
  assert.equal(state.data.kyc_status, 'PENDING');

  // not listed before approval
  const fam = await login('9000000011', 'USER');
  const q = `/gurujis?pooja_id=${poojas[0]._id}&locality_id=${localities[0]._id}&date=${DATE}&slot=MORNING`;
  const before = await api('GET', q, { token: fam.token });
  assert.ok(!before.data.items.some((i) => i.id === full.id));

  // admin sees it pending, with signed KYC links that work once and only when signed
  const list = await api('GET', '/admin/gurujis?kyc_status=PENDING', { token: admin.token });
  assert.ok(list.data.items.some((i) => i.id === full.id));
  const detail = await api('GET', `/admin/gurujis/${full.id}`, { token: admin.token });
  const url = detail.data.kyc.aadhaar_url.replace(env.PUBLIC_BASE_URL, base);
  assert.equal((await fetch(url)).status, 200);
  assert.equal((await fetch(url.split('?')[0])).status, 403);
  assert.equal((await fetch(url.replace(/sig=.{4}/, 'sig=0000'))).status, 403);

  // reject then re-submit then approve
  const rej = await api('PATCH', `/admin/gurujis/${full.id}/kyc`, { token: admin.token, body: { status: 'REJECTED' } });
  assert.equal(rej.status, 400); // reason required
  await api('PATCH', `/admin/gurujis/${full.id}/kyc`, { token: admin.token, body: { status: 'REJECTED', reason: 'Aadhaar photo is blurry' } });
  const afterRej = await api('GET', '/guruji/me', { token: full.token });
  assert.equal(afterRej.data.kyc_status, 'REJECTED');
  assert.equal(afterRej.data.kyc_rejection_reason, 'Aadhaar photo is blurry');
  const again = new FormData();
  again.append('aadhaar', JPG(), 'a2.jpg');
  assert.equal((await api('POST', '/guruji/kyc', { token: full.token, form: again })).status, 200);

  assert.equal((await approve(full.id)).status, 200);
  const after = await api('GET', q, { token: fam.token });
  const card = after.data.items.find((i) => i.id === full.id);
  assert.ok(card, 'verified guruji is listed');
  assert.equal(card.fee_with_samagri, 2600);
  assert.equal(card.phone, undefined);
  assert.equal(JSON.stringify(after.data).includes('+91'), false, 'no phone numbers in search');
});

test('guruji pooja fee rules', async () => {
  const g = await login('9100000003', 'GURUJI');
  const p = poojas[2]._id;
  const low = await api('PUT', `/guruji/poojas/${p}`, { token: g.token, body: { fee_without_samagri: 50, fee_with_samagri: 100 } });
  assert.equal(low.status, 400); // below the advance token
  const inv = await api('PUT', `/guruji/poojas/${p}`, { token: g.token, body: { fee_without_samagri: 2000, fee_with_samagri: 1500 } });
  assert.equal(inv.status, 400);
  const half = await api('PUT', `/guruji/poojas/${p}`, { token: g.token, body: { is_active: false } });
  assert.equal(half.status, 400); // cannot create a pooja without fees
});

// ---------------------------------------------------------------- booking
test('full booking journey: lock, pay, OTP start, complete, review, rating', async () => {
  const g = await onboardGuruji('9100000010', 'Pt. Anand Kulkarni');
  await approve(g.id);
  const fam = await login('9000000020', 'USER');
  await api('PATCH', '/users/me', { token: fam.token, body: { full_name: 'Sneha Deshmukh' } });
  const fam2 = await login('9000000021', 'USER');

  const b = await api('POST', '/bookings', { token: fam.token, body: bookBody(g) });
  assert.equal(b.status, 201, JSON.stringify(b));
  assert.equal(b.data.booking.status, 'PENDING_PAYMENT');
  assert.deepEqual(
    { d: b.data.booking.price_snapshot.dakshina, a: b.data.booking.price_snapshot.advance_token, f: b.data.booking.price_snapshot.convenience_fee, p: b.data.booking.price_snapshot.pay_online, bal: b.data.booking.price_snapshot.balance_due },
    { d: 2600, a: 100, f: 29, p: 129, bal: 2500 }
  );
  assert.equal(b.data.checkout.amount, 12900);
  assert.equal(b.data.booking.start_otp, undefined, 'OTP hidden until paid');
  assert.equal(b.data.booking.counterparty.phone, undefined, 'phone hidden until paid');

  // the same slot is locked for everyone else
  const clash = await api('POST', '/bookings', { token: fam2.token, body: bookBody(g) });
  assert.equal(clash.status, 409);
  const s = await api('GET', `/gurujis?pooja_id=${poojas[0]._id}&locality_id=${localities[0]._id}&date=${DATE}&slot=MORNING`, { token: fam2.token });
  assert.ok(!s.data.items.some((i) => i.id === g.id), 'locked slot hidden from search');
  // other slot of the same day is still free
  const other = await api('GET', `/gurujis?pooja_id=${poojas[0]._id}&locality_id=${localities[0]._id}&date=${DATE}&slot=EVENING`, { token: fam2.token });
  assert.ok(other.data.items.some((i) => i.id === g.id));

  // wrong signature is rejected, right one confirms; confirming twice is harmless
  const badPay = await api('POST', `/bookings/${b.data.booking.id}/verify-payment`, {
    token: fam.token,
    body: { razorpay_order_id: b.data.checkout.order_id, razorpay_payment_id: 'pay_x', razorpay_signature: 'wrong' },
  });
  assert.equal(badPay.status, 400);
  const ok = await pay(fam, b.data);
  assert.equal(ok.status, 200, JSON.stringify(ok));
  assert.equal(ok.data.status, 'CONFIRMED');
  assert.match(ok.data.start_otp, /^\d{4}$/);
  assert.match(ok.data.counterparty.phone, /^\+91/);
  assert.equal((await pay(fam, b.data)).status, 200);

  // Guruji view: address + family phone + offline check data, but never the OTP itself
  const gv = await api('GET', `/bookings/${b.data.booking.id}`, { token: g.token });
  assert.equal(gv.data.status, 'CONFIRMED');
  assert.ok(gv.data.address.line);
  assert.match(gv.data.counterparty.phone, /^\+91/);
  assert.ok(gv.data.start_verification.salt && gv.data.start_verification.hash);
  assert.equal(gv.data.start_otp, undefined);

  // strangers cannot see it
  assert.equal((await api('GET', `/bookings/${b.data.booking.id}`, { token: fam2.token })).status, 404);
  const mine = await api('GET', '/bookings', { token: g.token });
  assert.equal(mine.data.total, 1);

  // start: wrong OTP then right OTP
  const wrong = await api('POST', `/bookings/${b.data.booking.id}/start`, { token: g.token, body: { otp: ok.data.start_otp === '0000' ? '1111' : '0000' } });
  assert.equal(wrong.status, 400);
  assert.equal((await api('POST', `/bookings/${b.data.booking.id}/complete`, { token: g.token })).status, 409);
  const start = await api('POST', `/bookings/${b.data.booking.id}/start`, { token: g.token, body: { otp: ok.data.start_otp } });
  assert.equal(start.data.status, 'STARTED');
  const done = await api('POST', `/bookings/${b.data.booking.id}/complete`, { token: g.token });
  assert.equal(done.data.status, 'COMPLETED');

  // review once, only by the family
  assert.equal((await api('POST', `/bookings/${b.data.booking.id}/review`, { token: fam2.token, body: { rating: 5 } })).status, 404);
  const rv = await api('POST', `/bookings/${b.data.booking.id}/review`, { token: fam.token, body: { rating: 4, comment: 'Very punctual' } });
  assert.equal(rv.status, 200);
  assert.equal((await api('POST', `/bookings/${b.data.booking.id}/review`, { token: fam.token, body: { rating: 1 } })).status, 409);

  const pub = await api('GET', `/gurujis/${g.id}`, { token: fam2.token });
  assert.equal(pub.data.rating_avg, 4);
  assert.equal(pub.data.rating_count, 1);
  assert.equal(pub.data.total_poojas_completed, 1);
  assert.equal(pub.data.reviews[0].reviewer, 'Sneha');
  assert.equal(pub.data.reviews[0].comment, 'Very punctual');
});

test('double booking is impossible, even with 8 simultaneous requests', async () => {
  const g = await onboardGuruji('9100000020', 'Pt. Race Test');
  await approve(g.id);
  const families = await Promise.all([...Array(8)].map((_, i) => login(`900000010${i}`, 'USER')));
  const results = await Promise.all(families.map((f) => api('POST', '/bookings', { token: f.token, body: bookBody(g, { slot: 'AFTERNOON' }) })));
  const won = results.filter((r) => r.status === 201);
  const lost = results.filter((r) => r.status === 409);
  assert.equal(won.length, 1);
  assert.equal(lost.length, 7);
  assert.equal(await Booking.countDocuments({ guruji_id: g.id, slot_active: true }), 1);
});

test('unpaid lock expires and frees the slot; late payment is refunded if the slot was retaken', async () => {
  const g = await onboardGuruji('9100000030', 'Pt. Expiry Test');
  await approve(g.id);
  const a = await login('9000000030', 'USER');
  const b = await login('9000000031', 'USER');

  const first = await api('POST', '/bookings', { token: a.token, body: bookBody(g) });
  assert.equal(first.status, 201);
  await Booking.updateOne({ _id: first.data.booking.id }, { $set: { lock_expires_at: new Date(Date.now() - 1000) } });

  // B can book immediately: the expired lock is released on demand, no waiting for the cron
  const second = await api('POST', '/bookings', { token: b.token, body: bookBody(g) });
  assert.equal(second.status, 201, JSON.stringify(second));
  assert.equal((await Booking.findById(first.data.booking.id)).status, 'EXPIRED');

  // A pays after expiry but B already holds the slot: 409 and money goes back
  const late = await pay(a, first.data);
  assert.equal(late.status, 409);
  const rec = await Booking.findById(first.data.booking.id);
  assert.equal(rec.payment.status, 'REFUNDED');
  assert.equal(rec.payment.refunded_amount, 129);

  // if nobody retook the slot, a late payment simply revives the booking
  const c = await login('9000000032', 'USER');
  await Booking.updateOne({ _id: second.data.booking.id }, { $set: { lock_expires_at: new Date(Date.now() - 1000) } });
  assert.ok((await releaseExpiredLocks()) >= 1);
  const revived = await pay(b, second.data);
  assert.equal(revived.status, 200);
  assert.equal(revived.data.status, 'CONFIRMED');
  void c;
});

test('webhook confirms a booking if the app never called verify-payment', async () => {
  const g = await onboardGuruji('9100000040', 'Pt. Webhook Test');
  await approve(g.id);
  const u = await login('9000000040', 'USER');
  const b = await api('POST', '/bookings', { token: u.token, body: bookBody(g) });
  const evt = { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_wh_1', order_id: b.data.checkout.order_id, amount: 12900 } } } };
  const wh = await api('POST', '/payments/razorpay/webhook', { body: evt });
  assert.equal(wh.status, 200);
  assert.equal((await Booking.findById(b.data.booking.id)).status, 'CONFIRMED');
  // wrong amount is ignored
  const b2 = await api('POST', '/bookings', { token: u.token, body: bookBody(g, { slot: 'EVENING' }) });
  evt.payload.payment.entity = { id: 'pay_wh_2', order_id: b2.data.checkout.order_id, amount: 100 };
  await api('POST', '/payments/razorpay/webhook', { body: evt });
  assert.equal((await Booking.findById(b2.data.booking.id)).status, 'PENDING_PAYMENT');
});

test('cancellation rules and refunds', async () => {
  const g = await onboardGuruji('9100000050', 'Pt. Cancel Test');
  await approve(g.id);
  const u = await login('9000000050', 'USER');

  // user cancels >24h before: advance token refunded, platform fee kept, slot reopens
  const b1 = await api('POST', '/bookings', { token: u.token, body: bookBody(g) });
  await pay(u, b1.data);
  const c1 = await api('POST', `/bookings/${b1.data.booking.id}/cancel`, { token: u.token, body: { reason: 'Plan changed' } });
  assert.equal(c1.data.status, 'CANCELLED_BY_USER');
  assert.equal(c1.data.payment.refunded_amount, 100);
  assert.equal(c1.data.payment.status, 'PARTIALLY_REFUNDED');
  assert.equal((await api('POST', `/bookings/${b1.data.booking.id}/cancel`, { token: u.token })).status, 409);

  // user cancels <24h before: no refund, token becomes the Guruji's compensation
  const b2 = await api('POST', '/bookings', { token: u.token, body: bookBody(g) }); // slot is free again
  assert.equal(b2.status, 201);
  await pay(u, b2.data);
  await Booking.updateOne({ _id: b2.data.booking.id }, { $set: { date: todayIST() } }); // now the slot is imminent
  const c2 = await api('POST', `/bookings/${b2.data.booking.id}/cancel`, { token: u.token });
  assert.equal(c2.data.payment.refunded_amount, 0);
  assert.equal((await Booking.findById(b2.data.booking.id)).guruji_compensation, 100);

  // guruji cancels: family gets everything back and admin sees it needs reassignment
  const b3 = await api('POST', '/bookings', { token: u.token, body: bookBody(g, { slot: 'EVENING' }) });
  await pay(u, b3.data);
  const c3 = await api('POST', `/bookings/${b3.data.booking.id}/cancel`, { token: g.token, body: { reason: 'Emergency' } });
  assert.equal(c3.data.status, 'CANCELLED_BY_GURUJI');
  assert.equal(c3.data.payment.refunded_amount, 129);
  assert.equal(c3.data.payment.status, 'REFUNDED');
  const flagged = await api('GET', '/admin/bookings?needs_reassignment=true', { token: admin.token });
  assert.ok(flagged.data.items.some((i) => i.id === b3.data.booking.id));

  // cancelling an unpaid booking frees the slot
  const b4 = await api('POST', '/bookings', { token: u.token, body: bookBody(g, { slot: 'EVENING' }) });
  assert.equal((await api('POST', `/bookings/${b4.data.booking.id}/cancel`, { token: u.token })).data.status, 'CANCELLED_BY_USER');
});

test('guruji calendar blocks and conflicts', async () => {
  const g = await onboardGuruji('9100000060', 'Pt. Calendar Test');
  await approve(g.id);
  const u = await login('9000000060', 'USER');
  const month = DATE.slice(0, 7);
  const q = (slot) => `/gurujis?pooja_id=${poojas[0]._id}&locality_id=${localities[0]._id}&date=${DATE}&slot=${slot}`;

  assert.equal((await api('POST', '/guruji/availability', { token: g.token, body: { date: DATE, slot: 'EVENING' } })).status, 201);
  assert.ok(!(await api('GET', q('EVENING'), { token: u.token })).data.items.some((i) => i.id === g.id));
  assert.ok((await api('GET', q('MORNING'), { token: u.token })).data.items.some((i) => i.id === g.id));

  const full = await api('POST', '/guruji/availability', { token: g.token, body: { date: addDays(DATE, 1), slot: 'FULL' } });
  assert.equal(full.status, 201);
  const day2 = `/gurujis?pooja_id=${poojas[0]._id}&locality_id=${localities[0]._id}&date=${addDays(DATE, 1)}&slot=MORNING`;
  assert.ok(!(await api('GET', day2, { token: u.token })).data.items.some((i) => i.id === g.id));
  assert.equal((await api('POST', '/bookings', { token: u.token, body: bookBody(g, { date: addDays(DATE, 1) }) })).status, 409);

  const cal = await api('GET', `/guruji/availability?month=${month}`, { token: g.token });
  assert.ok(cal.data.blocks.length >= 1);
  assert.equal((await api('DELETE', `/guruji/availability/${full.data.id}`, { token: g.token })).status, 200);
  assert.equal((await api('DELETE', `/guruji/availability/${full.data.id}`, { token: g.token })).status, 404);

  // cannot block a slot that already has a booking
  const b = await api('POST', '/bookings', { token: u.token, body: bookBody(g, { slot: 'AFTERNOON' }) });
  assert.equal(b.status, 201);
  assert.equal((await api('POST', '/guruji/availability', { token: g.token, body: { date: DATE, slot: 'AFTERNOON' } })).status, 409);
  assert.equal((await api('POST', '/guruji/availability', { token: g.token, body: { date: DATE, slot: 'FULL' } })).status, 409);
  assert.equal((await api('POST', '/guruji/availability', { token: g.token, body: { date: '2020-01-01', slot: 'FULL' } })).status, 400);
});

test('compare, public profile, validation', async () => {
  const g1 = await onboardGuruji('9100000070', 'Pt. One', { fee: 1500 });
  const g2 = await onboardGuruji('9100000071', 'Pt. Two', { fee: 3000 });
  await approve(g1.id);
  await approve(g2.id);
  const u = await login('9000000070', 'USER');
  const cmp = await api('GET', `/gurujis/compare?ids=${g1.id},${g2.id}&pooja_id=${poojas[0]._id}`, { token: u.token });
  assert.equal(cmp.status, 200, JSON.stringify(cmp));
  assert.deepEqual(cmp.data.items.map((i) => i.fee_without_samagri).sort(), [1500, 3000]);
  assert.equal((await api('GET', `/gurujis/compare?ids=${g1.id}&pooja_id=${poojas[0]._id}`, { token: u.token })).status, 400);

  const pub = await api('GET', `/gurujis/${g1.id}`, { token: u.token });
  assert.equal(pub.data.poojas.length, 2);
  assert.equal(pub.data.education[0].degree, 'Karmakand Visharad');
  assert.equal(pub.data.phone, undefined);
  assert.equal((await api('GET', `/gurujis/${g1.id.slice(0, 20)}`, { token: u.token })).status, 400);
  assert.equal((await api('GET', `/gurujis?pooja_id=${poojas[0]._id}&locality_id=${localities[0]._id}&date=2020-01-01&slot=MORNING`, { token: u.token })).status, 400);
  assert.equal((await api('POST', '/bookings', { token: u.token, body: { ...bookBody(g1), address: { line: 'x' } } })).status, 400);
});

test('admin: settings drive the booking price and the subscription switch', async () => {
  const g = await onboardGuruji('9100000080', 'Pt. Settings Test');
  await approve(g.id);
  const u = await login('9000000080', 'USER');

  const upd = await api('PATCH', '/admin/settings', { token: admin.token, body: { convenience_fee: 49, advance_token: 200 } });
  assert.equal(upd.data.convenience_fee, 49);
  const b = await api('POST', '/bookings', { token: u.token, body: bookBody(g, { date: addDays(DATE, 3) }) });
  assert.equal(b.data.booking.price_snapshot.pay_online, 249);
  await api('PATCH', '/admin/settings', { token: admin.token, body: { convenience_fee: 29, advance_token: 100 } });
  // the earlier booking keeps its frozen price
  const still = await api('GET', `/bookings/${b.data.booking.id}`, { token: u.token });
  assert.equal(still.data.price_snapshot.pay_online, 249);

  // subscription ON: Guruji needs a running trial or paid plan
  await api('PATCH', '/admin/settings', { token: admin.token, body: { is_subscription_enabled: true } });
  const q = `/gurujis?pooja_id=${poojas[0]._id}&locality_id=${localities[0]._id}&date=${addDays(DATE, 7)}&slot=MORNING`;
  assert.ok((await api('GET', q, { token: u.token })).data.items.some((i) => i.id === g.id), 'trial running');
  await GurujiProfile.updateOne({ user_id: g.id }, { $set: { trial_ends_at: new Date(Date.now() - 1000) } });
  assert.ok(!(await api('GET', q, { token: u.token })).data.items.some((i) => i.id === g.id), 'trial over, not listed');
  await api('PATCH', '/admin/settings', { token: admin.token, body: { is_subscription_enabled: false } });
  assert.ok((await api('GET', q, { token: u.token })).data.items.some((i) => i.id === g.id), 'switch off, listed again');
});

test('admin: master data CRUD, reassign, dashboard', async () => {
  const p = await api('POST', '/admin/poojas', { token: admin.token, body: { name: { en: 'Test Pooja', mr: 'चाचणी' } } });
  assert.equal(p.status, 201);
  assert.equal((await api('POST', '/admin/poojas', { token: admin.token, body: { name: { en: 'Test Pooja' } } })).status, 409);
  const up = await api('PATCH', `/admin/poojas/${p.data._id}`, { token: admin.token, body: { name: { mr: 'नवीन' } } });
  assert.equal(up.data.name.en, 'Test Pooja', 'updating Marathi name keeps English name');
  await api('PATCH', `/admin/poojas/${p.data._id}`, { token: admin.token, body: { is_active: false } });
  assert.ok(!(await api('GET', '/poojas')).data.some((x) => x._id === p.data._id));
  const l = await api('POST', '/admin/localities', { token: admin.token, body: { name: { en: 'Test Nagar', mr: 'टेस्ट नगर' }, pincode: '422001' } });
  assert.equal(l.status, 201);

  const g1 = await onboardGuruji('9100000090', 'Pt. From');
  const g2 = await onboardGuruji('9100000091', 'Pt. To');
  await approve(g1.id);
  await approve(g2.id);
  const u = await login('9000000090', 'USER');
  const b = await api('POST', '/bookings', { token: u.token, body: bookBody(g1, { date: addDays(DATE, 10) }) });
  const paid = await pay(u, b.data);
  const re = await api('POST', `/admin/bookings/${b.data.booking.id}/reassign`, { token: admin.token, body: { guruji_id: g2.id, reason: 'Guruji unwell' } });
  assert.equal(re.status, 200, JSON.stringify(re));
  const newView = await api('GET', `/bookings/${b.data.booking.id}`, { token: g2.token });
  assert.equal(newView.status, 200);
  assert.equal((await api('GET', `/bookings/${b.data.booking.id}`, { token: g1.token })).status, 404);
  // the family's OTP still works with the new Guruji
  const st = await api('POST', `/bookings/${b.data.booking.id}/start`, { token: g2.token, body: { otp: paid.data.start_otp } });
  assert.equal(st.data.status, 'STARTED');
  assert.equal((await api('POST', `/admin/bookings/${b.data.booking.id}/reassign`, { token: admin.token, body: { guruji_id: g1.id } })).status, 409);

  const dash = await api('GET', '/admin/dashboard', { token: admin.token });
  assert.ok(dash.data.gurujis.verified >= 6);
  assert.ok(dash.data.revenue.platform_fees > 0);
  const all = await api('GET', '/admin/bookings?limit=5', { token: admin.token });
  assert.equal(all.data.items.length, 5);
});
