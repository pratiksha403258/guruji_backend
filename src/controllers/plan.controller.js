import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as p from '../services/plan.service.js';

export const list = asyncHandler(async (req, res) => ApiResponse(res, 200, await p.listPlans(req.query.q)));

export const create = asyncHandler(async (req, res) => ApiResponse(res, 201, await p.createPlan(req.body), 'Plan created'));

export const update = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await p.updatePlan(req.params.code, req.body), 'Plan updated')
);

export const remove = asyncHandler(async (req, res) => {
  await p.deletePlan(req.params.code);
  return ApiResponse(res, 200, null, 'Plan deleted');
});