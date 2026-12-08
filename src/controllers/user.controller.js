import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as userService from '../services/user.service.js';

export const updateMe = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await userService.updateMe(req.user._id, req.body), 'Profile updated')
);
