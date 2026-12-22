// export const ApiResponse = (res, statusCode, data, message = 'Success') => {
//   return res.status(statusCode).json({
//     success: true,
//     message,
//     data,
//   });
// };

import { indianDates } from './date.js';

export const ApiResponse = (res, statusCode, data, message = 'Success') => {
  return res.status(statusCode).json({
    success: true,
    message,
    data: indianDates(data), // booking dates go out as DD-MM-YYYY (DATE_FORMAT=ISO in .env turns this off)
  });
};