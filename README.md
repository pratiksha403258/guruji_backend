# Nashik Online Guruji: Backend API

Node.js 18+ · Express 4 · MongoDB (Mongoose) · Zod validation · JWT (access + rotating refresh)

Two kinds of people register with the **same 5 auth APIs** (phone + OTP):

| Role | Registers by | After login they must |
|---|---|---|
| `USER` (family) | `send-otp` → `verify-otp` | `PATCH /users/me` with `full_name` (+ `pref_lang`). Done. |
| `GURUJI` | `send-otp` → `verify-otp` | 1) `PUT /guruji/profile`  2) `POST /guruji/kyc`  3) `PUT /guruji/poojas/:poojaId` per pooja  4) wait for admin approval |
| `ADMIN` | seeded with `npm run seed`, logs in with the same OTP flow | - |

## Quick start

```bash
cp .env.example .env        # edit MONGO_URI and the two JWT secrets
npm install
npm run seed                # settings, localities, poojas, first admin (ADMIN_PHONE)
npm run dev                 # http://localhost:5000/api/v1   (health: /health)
```

In development `OTP_MODE=static` (OTP is always `1234`) and `PAYMENT_MODE=mock`
(any payment id works, signature must be `mock_signature`). The server **refuses to start in
production** with either of those still on.

Tests (they **drop** the database in `MONGO_URI`, use a throwaway DB):
```bash
MONGO_URI=mongodb://127.0.0.1:27017/nashik_guruji_test npm test
```
16 end-to-end tests cover onboarding, KYC, search, booking, payment, double-booking race,
expiry, cancellation/refunds, webhook, reassignment and admin.

## Response format

```json
{ "success": true, "message": "...", "data": { } }
{ "success": false, "message": "Validation failed", "errors": { "field": ["..."] } }
```
Lists: `data = { items, page, limit, total, total_pages }`. Send `Authorization: Bearer <access_token>`.
Dates are `YYYY-MM-DD` (IST). Money is whole rupees. **Every `guruji_id`/`id` for a Guruji is the Guruji's user id.**

## API reference (prefix `/api/v1`)

### Auth (all roles)
| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/auth/send-otp` | `{phone, role}` | role = USER, GURUJI or ADMIN |
| POST | `/auth/verify-otp` | `{phone, otp, role, fcm_token?}` | creates the account on first login. Returns `access_token`, `refresh_token`, `user`, `profile_completion`, `is_new_user` |
| POST | `/auth/refresh` | `{refresh_token}` | rotates. Re-using an old token logs out every session |
| POST | `/auth/logout` | `{refresh_token}` | |
| GET | `/auth/me` | | |

`profile_completion`: `INCOMPLETE` → `PENDING_KYC` (waiting for admin) → `COMPLETE`.
A rejected Guruji is `INCOMPLETE` with `kyc_status = REJECTED` (reason in `GET /guruji/me`).

### Public master data
`GET /localities` · `GET /poojas` (with samagri checklist) · `GET /config` (fees, subscription switch)

### Client (USER)
| `PATCH` | `/users/me` | `{full_name?, pref_lang?: "en"|"mr", fcm_token?}` |
|---|---|---|

### Guruji (GURUJI)
| Method | Path | Body |
|---|---|---|
| GET | `/guruji/me` | onboarding steps, KYC status + rejection reason, stats |
| PUT | `/guruji/profile` | **multipart**: `full_name, bio_en, bio_mr, experience_years, pathshala_name, education` (JSON `[{degree,institute,year}]`), `languages` (JSON array), `specializations` (JSON array), `service_locality_ids` (JSON array), `photo` (file, required the first time) |
| POST | `/guruji/kyc` | **multipart**: `aadhaar` (1 image/pdf), `certificates` (up to 3). Aadhaar *image* only, never the number |
| GET | `/guruji/poojas` | poojas this Guruji offers |
| PUT | `/guruji/poojas/:poojaId` | `{fee_without_samagri, fee_with_samagri, duration_min?, is_active?}`. Use `{is_active:false}` to switch off |
| GET | `/guruji/availability?month=YYYY-MM` | blocked slots + booked slots |
| POST | `/guruji/availability` | `{date, slot: MORNING|AFTERNOON|EVENING|FULL}` |
| DELETE | `/guruji/availability/:id` | |

### Search (USER)
| GET | `/gurujis?pooja_id&locality_id&date&slot&page&limit` | verified, free, serving that area. No phone numbers |
|---|---|---|
| GET | `/gurujis/compare?ids=a,b,c&pooja_id` | 2 to 3 Gurujis side by side |
| GET | `/gurujis/:id` | public profile, poojas + fees, latest reviews |

### Bookings
| Method | Path | Who | Notes |
|---|---|---|---|
| POST | `/bookings` | USER | `{guruji_id, pooja_id, locality_id, date, slot, with_samagri, address:{line, landmark?, pincode?, lat?, lng?}, notes?}`. Locks the slot 10 min, returns `checkout` (Razorpay order) |
| POST | `/bookings/:id/verify-payment` | USER | `{razorpay_order_id, razorpay_payment_id, razorpay_signature}` → `CONFIRMED` |
| POST | `/payments/razorpay/webhook` | Razorpay | backup confirmation, signature-checked on the raw body |
| GET | `/bookings?status&page` | USER, GURUJI | own bookings |
| GET | `/bookings/:id` | USER, GURUJI | phone + address revealed only when live. Family sees `start_otp`; Guruji sees `start_verification {salt, hash}` |
| POST | `/bookings/:id/cancel` | USER, GURUJI | `{reason?}` |
| POST | `/bookings/:id/start` | GURUJI | `{otp, started_at?}`. `started_at` is the app's offline timestamp |
| POST | `/bookings/:id/complete` | GURUJI | |
| POST | `/bookings/:id/review` | USER | `{rating 1-5, comment?}`, once, after completion |

Offline start check in the Guruji app: `sha256(salt + otp_typed_by_guruji) == hash` (hex). Then call `/start` when online.

### Admin (ADMIN)
`GET /admin/dashboard` · `GET|PATCH /admin/settings` · `GET /admin/gurujis?kyc_status=&q=` · `GET /admin/gurujis/:id` (KYC files as 15-minute signed links) · `PATCH /admin/gurujis/:id/kyc` `{status: VERIFIED|REJECTED, reason}` · `POST|PATCH /admin/poojas` · `POST|PATCH /admin/localities` · `GET /admin/bookings?status&date&guruji_id&needs_reassignment` · `POST /admin/bookings/:id/reassign` `{guruji_id, reason?}`

Also: `GET /files/kyc/:name?exp&sig` (signed link target, not called directly).

## Booking lifecycle

```
POST /bookings ──► PENDING_PAYMENT ──pay──► CONFIRMED ──OTP──► STARTED ──► COMPLETED ──► review
                        │  10 min, unpaid        │ cancel
                        ▼                        ▼
                     EXPIRED          CANCELLED_BY_USER / CANCELLED_BY_GURUJI
```

How the hard rules are enforced (in the database, not just in code):

- **No double booking**: partial unique index on `bookings (guruji_id, date, slot)` where `slot_active = true`. Tested with 8 simultaneous requests: exactly one wins.
- **10-minute lock**: a job runs every minute, and search/booking also free expired locks for the slot they touch.
- **Late payment**: if money arrives after the lock expired, the slot is re-taken if still free, otherwise the payment is refunded automatically.
- **Price snapshot**: fee, token and platform fee are copied into the booking; later changes never affect it.
- **Phone privacy**: never in search/profile; shown in a booking only while CONFIRMED/STARTED.

## Business rules I assumed (change in `src/config/constants.js` / admin settings)

- Slot start times for the 24-hour rule: MORNING 07:00, AFTERNOON 12:00, EVENING 17:00 (IST).
- A slot must be booked at least **3 hours** ahead, at most **180 days** ahead; one family can hold **3** unpaid locks.
- Online payment = `advance_token + convenience_fee` (defaults ₹100 + ₹29, editable in admin settings). `balance_due = dakshina - advance_token` is paid to the Guruji directly.
- Family cancels ≥ 24 h before: token refunded, platform fee kept. < 24 h: no refund, token recorded as Guruji compensation.
- Guruji cancels: full refund (token + fee), booking flagged `needs_reassignment` for support. `POST /admin/bookings/:id/reassign` swaps a **confirmed** booking to another Guruji (same price, same family OTP).
- Free trial starts when the Guruji is first approved (`free_trial_days`). When `is_subscription_enabled` is on, only Gurujis with a running trial or paid plan are listed.

## Production checklist

1. `NODE_ENV=production`, `OTP_MODE=msg91`, `PAYMENT_MODE=razorpay` + keys (the app exits if anything is unsafe).
2. Set Razorpay webhook to `POST https://<host>/api/v1/payments/razorpay/webhook`, events `payment.captured` and `order.paid`.
3. Put nginx / a load balancer in front, set `TRUST_PROXY=1`, `PUBLIC_BASE_URL`, and `CORS_ORIGINS` to the real admin-panel origin.
4. `UPLOAD_DIR` must be a persistent disk, and backed up. KYC files live in `private/` and are never served statically.
5. Run `npm run seed` once; review pincodes and Marathi names of the seeded localities and the samagri lists.
6. Run behind pm2/systemd/Docker. Several instances are fine (jobs are idempotent), but then move uploads to shared storage (S3/Cloudinary): only `src/services/storage.service.js` changes.

## Not included yet

Chat (Socket.io), masked calls (Exotel), real push/WhatsApp (`notification.service.js` is a logging stub), Guruji subscription *purchase* API (the switch and listing rules exist, the payment for plans does not), S3 storage driver.
**Written but not verified against live services**: MSG91 sending and live Razorpay calls (signature checks are tested; order/refund HTTP calls need your test keys).

## Folder map

```
src/config        env (fail-fast), db, constants
src/models        User, GurujiProfile, Pooja, Locality, GurujiPooja, AvailabilityBlock, Booking, Payment, Setting
src/validators    zod schemas per module
src/services      all business logic (booking.service.js is the core)
src/controllers   thin HTTP layer
src/routes        one router per module, mounted in routes/v1/index.js
src/jobs          slotRelease.job.js
scripts/seed.js   first-run data
tests/e2e.test.js full-flow tests
```
