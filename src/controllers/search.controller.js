// import { asyncHandler } from '../utils/asyncHandler.js';
// import { ApiResponse } from '../utils/ApiResponse.js';
// import * as s from '../services/search.service.js';

// export const search = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.searchGurujis(req.query)));
// export const compare = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.compareGurujis(req.query)));
// export const profile = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.getPublicGuruji(req.params.id)));

// export const list = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.listGurujis(req.query)));


import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as s from '../services/search.service.js';

export const search = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.searchGurujis(req.query)));
export const compare = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.compareGurujis(req.query)));
export const profile = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.getPublicGuruji(req.params.id)));

export const list = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.listGurujis(req.query)));
export const reviews = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.listGurujiReviews(req.params.id, req.query)));