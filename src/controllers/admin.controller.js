// import { asyncHandler } from '../utils/asyncHandler.js';
// import { ApiResponse } from '../utils/ApiResponse.js';
// import * as admin from '../services/admin.service.js';
// import * as master from '../services/master.service.js';
// import * as settings from '../services/settings.service.js';
// import * as bookings from '../services/booking.service.js';

// import * as authService from '../services/auth.service.js';

// export const dashboard = asyncHandler(
//   async (_req, res) => ApiResponse
//   (res, 200,
//      await admin.dashboard()
//     ));

// export const getSettings = asyncHandler(
//   async (_req, res) => ApiResponse(
//     res, 200, await settings.getSettings()
//   ));

// export const updateSettings = asyncHandler(
//   async (req, res) =>
//   ApiResponse(res, 200, await settings.updateSettings(req.body), 
//   'Settings updated'
// )
// );

// export const listGurujis = asyncHandler(
//   async (req, res) => ApiResponse(
//     res, 200, await admin.listGurujis(req.query)
//   ));

// export const getGuruji = asyncHandler(
//   async (req, res) => ApiResponse(
//     res, 200, await admin.getGuruji(req.params.id)
//   ));

// export const decideKyc = asyncHandler(async (req, res) =>
//   ApiResponse(res, 200, await admin.decideKyc(req.user._id, req.params.id, req.body), 'KYC decision saved')
// );

// export const createPooja = asyncHandler(
//   async (req, res) => ApiResponse(res, 201, await master.createPooja(req.body), 
//   'Pooja created'
// ));

// export const updatePooja = asyncHandler(
//   async (req, res) =>
//   ApiResponse(res, 200, await master.updatePooja(req.params.id, req.body), 
//   'Pooja updated')
// );
// export const createLocality = asyncHandler(
//   async (req, res) =>
//   ApiResponse(res, 201, await master.createLocality(req.body),
//    'Locality created')
// );
// export const updateLocality = asyncHandler(
//   async (req, res) =>
//   ApiResponse(res, 200, await master.updateLocality(req.params.id, req.body), 
//   'Locality updated')
// );

// export const listBookings = asyncHandler(async (req, res) => ApiResponse(
//   res, 200, await admin.listBookings(req.query)
// ));

// export const reassign = asyncHandler(async (req, res) =>
//   ApiResponse(res, 200, await bookings.reassignBooking(
//     req.user._id, req.params.id, req.body), 
//     'Booking reassigned')
// );


// export const logout = asyncHandler(async (req, res) => {
//   const result = await authService.adminLogout({
//     refresh_token: req.body?.refresh_token,
//     userId: req.user._id,
//     allDevices: req.body?.all_devices === true,
//   });
//   return ApiResponse(res, 200, result, 'Admin logged out');
// });



import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as admin from '../services/admin.service.js';
import * as master from '../services/master.service.js';
import * as settings from '../services/settings.service.js';
import * as bookings from '../services/booking.service.js';

export const dashboard = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await admin.enhancedDashboard(req.query))
);

export const getSettings = asyncHandler(async (_req, res) =>
  ApiResponse(res, 200, await settings.getSettings())
);

export const updateSettings = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await settings.updateSettings(req.body), 'Settings updated')
);

export const listGurujis = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await admin.listGurujis(req.query))
);

export const getGuruji = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await admin.getGuruji(req.params.id))
);

export const decideKyc = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await admin.decideKyc(req.user._id, req.params.id, req.body), 'KYC decision saved')
);

export const createPooja = asyncHandler(async (req, res) =>
  ApiResponse(res, 201, await master.createPooja(req.body), 'Pooja created')
);

export const updatePooja = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await master.updatePooja(req.params.id, req.body), 'Pooja updated')
);
export const getPooja = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await master.getPooja(req.params.id))
);

export const deletePooja = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await master.deletePooja(req.params.id), 'Pooja removed')
);

export const createLocality = asyncHandler(async (req, res) =>
  ApiResponse(res, 201, await master.createLocality(req.body), 'Locality created')
);

export const updateLocality = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await master.updateLocality(req.params.id, req.body), 'Locality updated')
);

export const listBookings = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await admin.listBookings(req.query))
);

export const reassign = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await bookings.reassignBooking(req.user._id, req.params.id, req.body), 'Booking reassigned')
);

export const logout = asyncHandler(async (req, res) => {
  const result = await admin.adminLogout({
    refresh_token: req.body?.refresh_token,
    userId: req.user._id,
    allDevices: req.body?.all_devices === true,
  });
  return ApiResponse(res, 200, result, 'Admin logged out');
});