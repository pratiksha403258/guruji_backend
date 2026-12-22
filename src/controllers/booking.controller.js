
// import { asyncHandler } from '../utils/asyncHandler.js';
// import { ApiResponse } from '../utils/ApiResponse.js';
// import * as b from '../services/booking.service.js';

// export const create = asyncHandler(async (req, res) =>
//   ApiResponse(res, 201, await b.createBooking(req.user, req.body), 'Slot locked. Complete the payment to confirm')
// );
// export const verifyPayment = asyncHandler(async (req, res) =>
//   ApiResponse(res, 200, await b.verifyPayment(req.user, req.params.id, req.body), 'Payment received. Waiting for the Guruji to confirm')
// );
// export const list = asyncHandler(async (req, res) => ApiResponse(res, 200, await b.listMyBookings(req.user, req.query)));
// export const detail = asyncHandler(async (req, res) => ApiResponse(res, 200, await b.getBooking(req.user, req.params.id)));
// export const cancel = asyncHandler(async (req, res) =>
//   ApiResponse(res, 200, await b.cancelBooking(req.user, req.params.id, req.body?.reason), 'Booking cancelled')
// );
// export const respond = asyncHandler(async (req, res) =>
//   ApiResponse(
//     res,
//     200,
//     await b.respondToBooking(req.user, req.params.id, req.body),
//     req.body.status === 'CONFIRMED'
//       ? 'Booking confirmed. The customer gets the start OTP when you mark that you have arrived'
//       : 'Booking denied. The customer is refunded'
//   )
// );
// export const arrived = asyncHandler(async (req, res) =>
//   ApiResponse(
//     res,
//     200,
//     await b.markArrival(req.user, req.params.id, req.body),
//     req.body.arrived ? 'Arrival confirmed. The customer can now see the start OTP' : 'Okay. No OTP is sent until you arrive'
//   )
// );
// export const startOtp = asyncHandler(async (req, res) =>
//   ApiResponse(res, 200, await b.getStartOtp(req.user, req.params.id))
// );
// export const arrival = asyncHandler(async (req, res) =>
//   ApiResponse(res, 200, await b.getArrival(req.user, req.params.id))
// );
// export const start = asyncHandler(async (req, res) =>
//   ApiResponse(res, 200, await b.startBooking(req.user, req.params.id, req.body), 'Pooja started')
// );
// export const complete = asyncHandler(async (req, res) =>
//   ApiResponse(res, 200, await b.completeBooking(req.user, req.params.id), 'Pooja completed')
// );
// export const review = asyncHandler(async (req, res) =>
//   ApiResponse(res, 200, await b.reviewBooking(req.user, req.params.id, req.body), 'Thanks for your review')
// );
// export const bookingReview = asyncHandler(async (req, res) =>
//   ApiResponse(res, 200, await b.getBookingReview(req.user, req.params.id))
// );

// export const razorpayWebhook = asyncHandler(async (req, res) => {
//   const result = await b.handleRazorpayWebhook({
//     rawBody: req.rawBody,
//     signature: req.headers['x-razorpay-signature'],
//     event: req.body,
//   });
//   return ApiResponse(res, 200, result);
// });

// export const otp = asyncHandler(async (req, res) => ApiResponse
//   (
//     res,
//      200,
//      await b.getStartOtp
//     (req.user, req.params.id)
//   ));

// // import { asyncHandler } from '../utils/asyncHandler.js';
// // import { ApiResponse } from '../utils/ApiResponse.js';
// // import * as b from '../services/booking.service.js';

// // export const create = asyncHandler(async (req, res) =>
// //   ApiResponse(res, 201, await b.createBooking(req.user, req.body), 'Slot locked. Complete the payment to confirm')
// // );
// // export const verifyPayment = asyncHandler(async (req, res) =>
// //   ApiResponse(res, 200, await b.verifyPayment(req.user, req.params.id, req.body), 'Booking confirmed')
// // );
// // export const list = asyncHandler(async (req, res) => ApiResponse(res, 200, await b.listMyBookings(req.user, req.query)));
// // export const detail = asyncHandler(async (req, res) => ApiResponse(res, 200, await b.getBooking(req.user, req.params.id)));
// // export const cancel = asyncHandler(async (req, res) =>
// //   ApiResponse(res, 200, await b.cancelBooking(req.user, req.params.id, req.body?.reason), 'Booking cancelled')
// // );
// // export const start = asyncHandler(async (req, res) =>
// //   ApiResponse(res, 200, await b.startBooking(req.user, req.params.id, req.body), 'Pooja started')
// // );
// // export const complete = asyncHandler(async (req, res) =>
// //   ApiResponse(res, 200, await b.completeBooking(req.user, req.params.id), 'Pooja completed')
// // );
// // export const review = asyncHandler(async (req, res) =>
// //   ApiResponse(res, 200, await b.reviewBooking(req.user, req.params.id, req.body), 'Thanks for your review')
// // );

// // export const razorpayWebhook = asyncHandler(async (req, res) => {
// //   const result = await b.handleRazorpayWebhook({
// //     rawBody: req.rawBody,
// //     signature: req.headers['x-razorpay-signature'],
// //     event: req.body,
// //   });
// //   return ApiResponse(res, 200, result);
// // });


// import { asyncHandler } from '../utils/asyncHandler.js';
// import { ApiResponse } from '../utils/ApiResponse.js';
// import * as b from '../services/booking.service.js';

// export const create = asyncHandler(async (req, res) =>
//   ApiResponse(res, 201, await b.createBooking(req.user, req.body), 'Slot locked. Complete the payment to confirm')
// );
// export const verifyPayment = asyncHandler(async (req, res) =>
//   ApiResponse(res, 200, await b.verifyPayment(req.user, req.params.id, req.body), 'Payment received. Waiting for the Guruji to confirm')
// );
// export const list = asyncHandler(async (req, res) => ApiResponse(res, 200, await b.listMyBookings(req.user, req.query)));
// export const detail = asyncHandler(async (req, res) => ApiResponse(res, 200, await b.getBooking(req.user, req.params.id)));
// export const cancel = asyncHandler(async (req, res) =>
//   ApiResponse(res, 200, await b.cancelBooking(req.user, req.params.id, req.body?.reason), 'Booking cancelled')
// );
// export const respond = asyncHandler(async (req, res) =>
//   ApiResponse(
//     res,
//     200,
//     await b.respondToBooking(req.user, req.params.id, req.body),
//     req.body.status === 'CONFIRMED'
//       ? 'Booking confirmed. The customer gets the start OTP when you mark that you have arrived'
//       : 'Booking denied. The customer is refunded'
//   )
// );
// export const arrived = asyncHandler(async (req, res) =>
//   ApiResponse(
//     res,
//     200,
//     await b.markArrival(req.user, req.params.id, req.body),
//     req.body.arrived ? 'Arrival confirmed. The customer can now see the start OTP' : 'Okay. No OTP is sent until you arrive'
//   )
// );
// export const start = asyncHandler(async (req, res) =>
//   ApiResponse(res, 200, await b.startBooking(req.user, req.params.id, req.body), 'Pooja started')
// );
// export const complete = asyncHandler(async (req, res) =>
//   ApiResponse(res, 200, await b.completeBooking(req.user, req.params.id), 'Pooja completed')
// );
// export const review = asyncHandler(async (req, res) =>
//   ApiResponse(res, 200, await b.reviewBooking(req.user, req.params.id, req.body), 'Thanks for your review')
// );

// export const razorpayWebhook = asyncHandler(async (req, res) => {
//   const result = await b.handleRazorpayWebhook({
//     rawBody: req.rawBody,
//     signature: req.headers['x-razorpay-signature'],
//     event: req.body,
//   });
//   return ApiResponse(res, 200, result);
// });




import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as b from '../services/booking.service.js';

export const create = asyncHandler(async (req, res) =>
  ApiResponse(res, 201, await b.createBooking(req.user, req.body), 'Slot locked. Complete the payment to confirm')
);
export const verifyPayment = asyncHandler(async (req, res) =>
  ApiResponse(
    res,
    200,
    await b.verifyPayment(req.user, req.params.id, req.body),
    req.body.payment_method === 'COD'
      ? 'Cash on delivery selected. Nothing was charged. Waiting for the Guruji to confirm'
      : 'Payment received. Waiting for the Guruji to confirm'
  )
);
export const list = asyncHandler(async (req, res) => ApiResponse(res, 200, await b.listMyBookings(req.user, req.query)));
export const detail = asyncHandler(async (req, res) => ApiResponse(res, 200, await b.getBooking(req.user, req.params.id)));
export const cancel = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await b.cancelBooking(req.user, req.params.id, req.body?.reason), 'Booking cancelled')
);
export const respond = asyncHandler(async (req, res) =>
  ApiResponse(
    res,
    200,
    await b.respondToBooking(req.user, req.params.id, req.body),
    req.body.status === 'CONFIRMED'
      ? 'Booking confirmed. The customer gets the start OTP when you mark that you have arrived'
      : 'Booking denied. The customer is refunded'
  )
);
export const arrived = asyncHandler(async (req, res) =>
  ApiResponse(
    res,
    200,
    await b.markArrival(req.user, req.params.id, req.body),
    req.body.arrived ? 'Arrival confirmed. The customer can now see the start OTP' : 'Okay. No OTP is sent until you arrive'
  )
);
export const startOtp = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await b.getStartOtp(req.user, req.params.id))
);
export const arrival = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await b.getArrival(req.user, req.params.id))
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
export const bookingReview = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await b.getBookingReview(req.user, req.params.id))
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