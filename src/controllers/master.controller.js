// import { asyncHandler } from '../utils/asyncHandler.js';
// import { ApiResponse } from '../utils/ApiResponse.js';
// import * as master from '../services/master.service.js';
// import * as settings from '../services/settings.service.js';

// export const localities = asyncHandler(async (_req, res) => ApiResponse(res, 200, await master.listLocalities()));
// export const poojas = asyncHandler(async (_req, res) => ApiResponse(res, 200, await master.listPoojas()));
// export const config = asyncHandler(async (_req, res) =>
//   ApiResponse(res, 200, settings.publicConfig(await settings.getSettings()))
// );




import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as master from '../services/master.service.js';
import * as settings from '../services/settings.service.js';

export const localities = asyncHandler(async (req, res) => ApiResponse(res, 200, await master.listLocalities(req.query)));
export const poojas = asyncHandler(async (req, res) => ApiResponse(res, 200, await master.listPoojas(req.query)));
export const config = asyncHandler(async (_req, res) =>
  ApiResponse(res, 200, settings.publicConfig(await settings.getSettings()))
);