import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as l from '../services/location.service.js';

export const ping = asyncHandler(async (req, res) => ApiResponse(res, 200, await l.pingLocation(req.user, req.params.id, req.body)));
export const get = asyncHandler(async (req, res) => ApiResponse(res, 200, await l.getLocation(req.user, req.params.id)));