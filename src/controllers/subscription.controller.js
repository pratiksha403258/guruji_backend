import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as s from '../services/subscription.service.js';

// ---- Guruji
export const myPlan = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.getMySubscription(req.user._id)));

export const purchase = asyncHandler(async (req, res) =>
  ApiResponse(res, 201, await s.purchase(req.user, req.body), 'Plan order created')
);

export const verifyPayment = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await s.verifyPurchase(req.user, req.params.id, req.body), 'Plan activated')
);

// ---- Admin
export const adminList = asyncHandler(async (req, res) => ApiResponse(res, 200, await s.adminListSubscriptions(req.query)));