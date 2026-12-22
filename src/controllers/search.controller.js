

// import { asyncHandler } from '../utils/asyncHandler.js';
// import { ApiResponse } from '../utils/ApiResponse.js';
// import * as s from '../services/search.service.js';
// import { ApiError } from '../utils/ApiError.js';

// /**
//  * GET /gurujis
//  *  - locality_id + date + slot -> availability search (Gurujis who are busy in that slot are hidden)
//  *  - none of the three         -> plain list, e.g. ?pooja_id=...&q=...  (same as /gurujis/all)
//  *  - only some of them         -> 400 that says what is missing, instead of a confusing 404
//  */
// export const search = asyncHandler(async (req, res) => {
//   const { locality_id, date, slot } = req.query;
//   const missing = Object.entries({ locality_id, date, slot }).filter(([, v]) => !v).map(([k]) => k);
//   if (missing.length === 0) return ApiResponse(res, 200, await s.searchGurujis(req.query));
//   if (missing.length === 3) return ApiResponse(res, 200, await s.listGurujis(req.query));
//   throw ApiError.badRequest(`Availability search needs locality_id, date and slot. Missing: ${missing.join(', ')}`);
// });
// export const compare = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.compareGurujis(req.query)));
// export const profile = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.getPublicGuruji(req.params.id)));

// export const list = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.listGurujis(req.query)));
// export const reviews = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.listGurujiReviews(req.params.id, req.query)));



import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as s from '../services/search.service.js';

/**
 * GET /gurujis
 *  - locality_id + date + slot -> availability search (Gurujis who are busy in that slot are hidden)
 *  - none or partial          -> plain list, e.g. ?pooja_id=...&q=...&locality_id=...
 */
export const search = asyncHandler(async (req, res) => {
  const { locality_id, date, slot } = req.query;
  const hasAll = !!(locality_id && date && slot);

  if (hasAll) {
    return ApiResponse(res, 200, await s.searchGurujis(req.query));
  }

  // Fall back to normal listing when date/slot are missing
  return ApiResponse(res, 200, await s.listGurujis(req.query));
});

export const compare = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.compareGurujis(req.query)));
export const profile = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.getPublicGuruji(req.params.id)));

export const list = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.listGurujis(req.query)));
export const reviews = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.listGurujiReviews(req.params.id, req.query)));