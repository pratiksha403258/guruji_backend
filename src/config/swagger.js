import swaggerJsdoc from 'swagger-jsdoc';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const routesDir = path.resolve(__dirname, '../routes');

const options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Pooja Booking API',
      version: '1.0.0',
      description: `
## 📖 Frontend Integration Guide

### 🔐 Authentication (OTP based)
1. **Send OTP** → \`POST /auth/send-otp\` with \`{ phone, role }\`
   - \`phone\` MUST be \`+91XXXXXXXXXX\` (10 digits, first digit 6-9)
   - \`role\` ∈ \`CUSTOMER\` | \`GURUJI\` | \`ADMIN\`
2. **Verify OTP** → \`POST /auth/verify-otp\` with \`{ phone, otp, role, fcm_token }\`
   - Returns \`access_token\` + \`refresh_token\` + public \`user\`
3. Send \`Authorization: Bearer <access_token>\` on every protected call
4. **Refresh** → \`POST /auth/refresh\` with \`{ refresh_token }\`
5. **Logout** → \`POST /auth/logout\` with \`{ refresh_token }\`

### 📱 Standard Response Envelope
Success: \`{ "statusCode": 200, "data": {}, "message": "Success", "success": true }\`
Error: \`{ "statusCode": 400, "data": null, "message": "Validation failed", "success": false, "errors": [] }\`

### 🎭 Roles
- **CUSTOMER** → books poojas, pays, reviews
- **GURUJI** → profile, poojas, availability, accepts bookings
- **ADMIN** → master data, KYC approvals, settings, reassignments

### 💰 Booking + Payment flow
1. \`POST /bookings\` → \`PENDING_PAYMENT\` (slot locked)
2. \`POST /bookings/{id}/verify-payment\` → Razorpay OR \`payment_method: "COD"\`
3. Guruji responds → \`PATCH /bookings/{id}/status\`
4. Guruji marks arrival → \`POST /bookings/{id}/arrived\`
5. Customer fetches start OTP → \`GET /bookings/{id}/otp\`
6. Guruji starts with OTP → \`POST /bookings/{id}/start\`
7. Guruji completes → \`POST /bookings/{id}/complete\`
8. Customer reviews → \`POST /bookings/{id}/review\`
      `,
      contact: { name: 'Backend Team' },
    },
    servers: [
      // Relative URL uses whatever host the docs are opened on (localhost, LAN IP, or prod domain)
      { url: '/api/v1', description: 'Current Host (Auto)' },
      { url: 'http://localhost:2004/api/v1', description: 'Localhost' },
      { url: 'https://api.yourdomain.com/api/v1', description: 'Production' },
    ],
    tags: [
      { name: 'Auth', description: 'OTP-based authentication' },
      { name: 'Bookings', description: 'Booking lifecycle' },
      { name: 'Guruji', description: 'Guruji profile, poojas, availability' },
      { name: 'Admin', description: 'Master data, KYC, settings, reassignments' },
      { name: 'Commissions', description: 'Admin commission management (PERCENT or FLAT)' },
      { name: 'Sliders', description: 'Home screen / promotional sliders' },
      { name: 'Search', description: 'Global search for users' },
      { name: 'KYC Plans', description: 'Guruji KYC plan choices' },
      { name: 'Calendar', description: 'Guruji availability blocking and calendar view' },
      { name: 'Reviews', description: 'Booking reviews with images' },
      { name: 'Notifications', description: 'Push notifications and FCM tokens' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Paste the **access_token** returned from /auth/verify-otp',
        },
      },
      schemas: {
        ApiResponse: {
          type: 'object',
          properties: {
            statusCode: { type: 'integer', example: 200 },
            data: { type: 'object', nullable: true },
            message: { type: 'string', example: 'Success' },
            success: { type: 'boolean', example: true },
          },
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            statusCode: { type: 'integer', example: 400 },
            data: { type: 'object', nullable: true, example: null },
            message: { type: 'string', example: 'Validation failed' },
            success: { type: 'boolean', example: false },
            errors: { type: 'array', items: { type: 'string' } },
          },
        },
        SendOtpRequest: {
          type: 'object',
          required: ['phone', 'role'],
          properties: {
            phone: { type: 'string', example: '+919876543210' },
            role: { type: 'string', enum: ['CUSTOMER', 'GURUJI', 'ADMIN'], example: 'CUSTOMER' },
          },
        },
        VerifyOtpRequest: {
          type: 'object',
          required: ['phone', 'otp', 'role'],
          properties: {
            phone: { type: 'string', example: '+919876543210' },
            otp: { type: 'string', example: '1234' },
            role: { type: 'string', enum: ['CUSTOMER', 'GURUJI', 'ADMIN'], example: 'CUSTOMER' },
            fcm_token: { type: 'string', nullable: true },
          },
        },
        AuthResponse: {
          type: 'object',
          properties: {
            access_token: { type: 'string' },
            refresh_token: { type: 'string' },
            user: {
              type: 'object',
              properties: {
                _id: { type: 'string' },
                phone: { type: 'string' },
                role: { type: 'string' },
                full_name: { type: 'string', nullable: true },
                full_name_mr: { type: 'string', nullable: true },
                pref_lang: { type: 'string' },
                profile_completed: { type: 'boolean' },
                kyc_status: { type: 'string', nullable: true },
              },
            },
          },
        },
        RefreshRequest: {
          type: 'object',
          required: ['refresh_token'],
          properties: { refresh_token: { type: 'string' } },
        },
        LogoutRequest: {
          type: 'object',
          properties: { refresh_token: { type: 'string' } },
        },
        UpdateMeRequest: {
          type: 'object',
          properties: {
            full_name: { type: 'string', maxLength: 80, example: 'Rahul Sharma' },
            full_name_mr: { type: 'string', maxLength: 80, example: 'राहुल शर्मा' },
            pref_lang: { type: 'string', enum: ['en', 'mr'] },
            fcm_token: { type: 'string' },
          },
        },
        CreateBookingRequest: {
          type: 'object',
          required: ['guruji_id', 'pooja_id', 'locality_id', 'date', 'slot'],
          properties: {
            guruji_id: { type: 'string', example: '65f1a2b3c4d5e6f7a8b9c0d1' },
            pooja_id: { type: 'string', example: '65f1a2b3c4d5e6f7a8b9c0d1' },
            locality_id: { type: 'string', example: '65f1a2b3c4d5e6f7a8b9c0d1' },
            date: { type: 'string', example: '15-01-2025', description: 'DD-MM-YYYY or YYYY-MM-DD' },
            slot: { type: 'string', enum: ['MORNING', 'AFTERNOON', 'EVENING'], example: 'MORNING' },
            with_samagri: { type: 'boolean', example: false },
            address: { type: 'object', example: { line: '123 Main St', pincode: '411038' } },
            notes: { type: 'string', nullable: true, example: 'Please bring extra flowers' },
            pay_advance: { type: 'boolean', example: true, description: 'Set false for COD directly' },
          },
        },
        VerifyPaymentRequest: {
          type: 'object',
          properties: {
            payment_method: { type: 'string', enum: ['RAZORPAY', 'COD'], example: 'COD' },
            razorpay_order_id: { type: 'string', nullable: true },
            razorpay_payment_id: { type: 'string', nullable: true },
            razorpay_signature: { type: 'string', nullable: true },
          },
        },
        RespondBookingRequest: {
          type: 'object',
          required: ['status'],
          properties: {
            status: { type: 'string', enum: ['CONFIRMED', 'DENIED'], example: 'CONFIRMED' },
            reason: { type: 'string', nullable: true },
          },
        },
        ArrivalRequest: {
          type: 'object',
          required: ['arrived'],
          properties: { arrived: { type: 'boolean', example: true } },
        },
        StartBookingRequest: {
          type: 'object',
          required: ['otp'],
          properties: {
            otp: { type: 'string', example: '1234' },
            started_at: { type: 'string', format: 'date-time', nullable: true },
          },
        },
        ReviewRequest: {
          type: 'object',
          required: ['rating'],
          properties: {
            rating: { type: 'integer', minimum: 1, maximum: 5, example: 5 },
            comment: { type: 'string', nullable: true, example: 'Great pooja!' },
          },
        },
        CancelBookingRequest: {
          type: 'object',
          properties: { reason: { type: 'string', nullable: true } },
        },
        PoojaBody: {
          type: 'object',
          required: ['name'],
          properties: {
            name: {
              type: 'object',
              required: ['en'],
              properties: {
                en: { type: 'string', example: 'Satyanarayan Pooja' },
                mr: { type: 'string', example: 'सत्यनारायण पूजा' },
              },
            },
            category: { type: 'string' },
            icon_url: { type: 'string', nullable: true },
            is_active: { type: 'boolean' },
            is_custom: { type: 'boolean' },
            samagri_items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: {
                    type: 'object',
                    properties: { en: { type: 'string' }, mr: { type: 'string' } },
                  },
                  qty: { type: 'string' },
                },
              },
            },
          },
        },
        LocalityBody: {
          type: 'object',
          required: ['name'],
          properties: {
            name: {
              type: 'object',
              required: ['en'],
              properties: {
                en: { type: 'string', example: 'Kothrud' },
                mr: { type: 'string', example: 'कोथरूड' },
              },
            },
            city: { type: 'string', example: 'Pune' },
            is_active: { type: 'boolean' },
          },
        },
        SettingsBody: {
          type: 'object',
          properties: {
            is_subscription_enabled: { type: 'boolean' },
            free_trial_days: { type: 'integer' },
            convenience_fee: { type: 'number' },
            advance_token: { type: 'number' },
            plans: { type: 'array', items: { type: 'object' } },
          },
        },
        KycDecisionBody: {
          type: 'object',
          required: ['status'],
          properties: {
            status: { type: 'string', enum: ['APPROVED', 'REJECTED'] },
            reason: { type: 'string', nullable: true },
          },
        },
        ReassignBody: {
          type: 'object',
          required: ['guruji_id'],
          properties: {
            guruji_id: { type: 'string' },
            reason: { type: 'string', nullable: true },
          },
        },

        // ═══════════════════════════════════════════════════════════════════════
        // Feature schemas (commissions, sliders, calendar, reviews, batch, fcm)
        // ═══════════════════════════════════════════════════════════════════════

        Commission: {
          type: 'object',
          properties: {
            _id: { type: 'string', example: '65f1a2b3c4d5e6f7a8b9c0d1' },
            name: { type: 'string', example: 'Default 10%' },
            type: { type: 'string', enum: ['PERCENT', 'FLAT'], example: 'PERCENT' },
            value: { type: 'number', example: 10 },
            is_default: { type: 'boolean', example: true },
            is_active: { type: 'boolean', example: true },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        CreateCommissionBody: {
          type: 'object',
          required: ['name', 'type', 'value'],
          properties: {
            name: { type: 'string', minLength: 2, maxLength: 60, example: 'Default 10%' },
            type: { type: 'string', enum: ['PERCENT', 'FLAT'], example: 'PERCENT' },
            value: { type: 'number', minimum: 0, maximum: 100000, example: 10 },
            is_default: { type: 'boolean', example: true },
            is_active: { type: 'boolean', example: true },
          },
        },
        UpdateCommissionBody: {
          type: 'object',
          properties: {
            name: { type: 'string', minLength: 2, maxLength: 60 },
            type: { type: 'string', enum: ['PERCENT', 'FLAT'] },
            value: { type: 'number', minimum: 0, maximum: 100000 },
            is_default: { type: 'boolean' },
            is_active: { type: 'boolean' },
          },
        },
        AssignCommissionBody: {
          type: 'object',
          required: ['commission_id'],
          properties: {
            commission_id: { type: 'string', nullable: true, example: '65f1a2b3c4d5e6f7a8b9c0d1' },
          },
        },
        Slider: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            placement: { type: 'string', example: 'HOME_TOP' },
            title: { type: 'string', example: 'Special Pooja Offer' },
            link: { type: 'string', example: 'https://example.com/offer' },
            sort_order: { type: 'integer', example: 1 },
            is_active: { type: 'boolean', example: true },
            image_url: { type: 'string', example: 'https://cdn.example.com/slider.jpg' },
            ratio: { type: 'string', example: '16:9' },
          },
        },
        CreateSliderBody: {
          type: 'object',
          required: ['placement'],
          properties: {
            placement: { type: 'string', example: 'HOME_TOP' },
            title: { type: 'string', maxLength: 120 },
            link: { type: 'string', maxLength: 500 },
            sort_order: { type: 'integer', minimum: 0, maximum: 1000 },
            image: { type: 'string', format: 'binary' },
          },
        },
        UpdateSliderBody: {
          type: 'object',
          properties: {
            title: { type: 'string', maxLength: 120 },
            link: { type: 'string', maxLength: 500 },
            sort_order: { type: 'integer', minimum: 0, maximum: 1000 },
            is_active: { type: 'boolean' },
          },
        },
        BlockRangeBody: {
          type: 'object',
          required: ['from', 'to'],
          properties: {
            from: { type: 'string', example: '15-01-2025', description: 'DD-MM-YYYY or YYYY-MM-DD' },
            to: { type: 'string', example: '20-01-2025', description: 'DD-MM-YYYY or YYYY-MM-DD' },
            slot: { type: 'string', enum: ['MORNING', 'AFTERNOON', 'EVENING', 'FULL'], example: 'FULL' },
          },
        },
        ReviewWithImagesBody: {
          type: 'object',
          required: ['rating'],
          properties: {
            rating: { type: 'integer', minimum: 1, maximum: 5, example: 5 },
            comment: { type: 'string', maxLength: 500, example: 'Excellent pooja!' },
            images: {
              type: 'array',
              items: { type: 'string', format: 'binary' },
              maxItems: 5,
              description: 'Review images (max 5)',
            },
          },
        },
        BatchBookingBody: {
          type: 'object',
          required: ['items'],
          properties: {
            items: {
              type: 'array',
              minItems: 1,
              maxItems: 10,
              items: {
                type: 'object',
                required: ['guruji_id', 'pooja_id', 'locality_id', 'date', 'slot'],
                properties: {
                  guruji_id: { type: 'string' },
                  pooja_id: { type: 'string' },
                  locality_id: { type: 'string' },
                  date: { type: 'string', example: '15-01-2025' },
                  slot: { type: 'string', enum: ['MORNING', 'AFTERNOON', 'EVENING'] },
                  with_samagri: { type: 'boolean' },
                  address: { type: 'object' },
                  notes: { type: 'string' },
                  pay_advance: { type: 'boolean' },
                  time: { type: 'string', example: '10:30' },
                },
              },
            },
          },
        },
        FcmTokenBody: {
          type: 'object',
          required: ['fcm_token'],
          properties: {
            fcm_token: { type: 'string', minLength: 1, maxLength: 500, example: 'dGVzdC10b2tlbi1leGFtcGxl' },
          },
        },
      },
      responses: {
        Unauthorized: {
          description: 'Missing or invalid token',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
        },
        Forbidden: {
          description: 'Role not allowed',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
        },
        NotFound: {
          description: 'Resource not found',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
        },
        BadRequest: {
          description: 'Validation error',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
        },
      },
    },
  },
  // 👇 EXPLICIT list of every route file (no globs that can silently fail)
  apis: [
    path.join(routesDir, 'admin.routes.js'),
    path.join(routesDir, 'auth.routes.js'),
    path.join(routesDir, 'booking.routes.js'),
    path.join(routesDir, 'features.routes.js'),
    path.join(routesDir, 'guruji.routes.js'),
    path.join(routesDir, 'master.routes.js'),
    path.join(routesDir, 'search.routes.js'),
    path.join(routesDir, 'subscription.routes.js'),
    path.join(routesDir, 'user.routes.js'),
    path.join(routesDir, 'v1', 'index.js'),
  ],
};

export const swaggerSpec = swaggerJsdoc(options);

// 🔎 Debug print so you can SEE at boot that paths were loaded
console.log(
  `[Swagger] Loaded ${Object.keys(swaggerSpec.paths || {}).length} paths:`,
  Object.keys(swaggerSpec.paths || {})
);