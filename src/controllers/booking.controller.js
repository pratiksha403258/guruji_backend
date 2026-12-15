import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as b from '../services/booking.service.js';

export const create = asyncHandler(async (req, res) =>
  ApiResponse(res, 201, await b.createBooking(req.user, req.body), 'Slot locked. Complete the payment to confirm')
);
export const verifyPayment = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await b.verifyPayment(req.user, req.params.id, req.body), 'Booking confirmed')
);
export const list = asyncHandler(async (req, res) => ApiResponse(res, 200, await b.listMyBookings(req.user, req.query)));
export const detail = asyncHandler(async (req, res) => ApiResponse(res, 200, await b.getBooking(req.user, req.params.id)));
export const cancel = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await b.cancelBooking(req.user, req.params.id, req.body?.reason), 'Booking cancelled')
);
export const start = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await b.startBooking(req.user, req.params.id, req.body), 'Pooja started')
);
export const complete = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await b.completeBooking(req.user, req.params.id), 'Pooja completed')
);
export const review = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await b.reviewBooking(req.user, req.params.id, req.body), 'Thanks for your review')
);

export const razorpayWebhook = asyncHandler(async (req, res) => {
  const result = await b.handleRazorpayWebhook({
    rawBody: req.rawBody,
    signature: req.headers['x-razorpay-signature'],
    event: req.body,
  });
  return ApiResponse(res, 200, result);
});

export const otp = asyncHandler(async (req, res) => ApiResponse
  (
    res,
     200,
     await b.getStartOtp
    (req.user, req.params.id)
  ));
