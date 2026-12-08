import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as g from '../services/guruji.service.js';

export const me = asyncHandler(async (req, res) => ApiResponse(res, 200, await g.getMyGurujiState(req.user._id)));

export const saveProfile = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await g.saveProfile(req.user._id, req.body, req.file), 'Profile saved')
);

export const submitKyc = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await g.submitKyc(req.user._id, req.files), 'KYC submitted for approval')
);

export const listPoojas = asyncHandler(async (req, res) => ApiResponse(res, 200, await g.listMyPoojas(req.user._id)));

export const upsertPooja = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await g.upsertMyPooja(req.user._id, req.params.poojaId, req.body), 'Pooja saved')
);

export const getAvailability = asyncHandler(async (req, res) =>
  ApiResponse(res, 200, await g.getAvailability(req.user._id, req.query.month))
);

export const addBlock = asyncHandler(async (req, res) =>
  ApiResponse(res, 201, await g.addBlock(req.user._id, req.body), 'Date blocked')
);

export const removeBlock = asyncHandler(async (req, res) => {
  await g.removeBlock(req.user._id, req.params.id);
  return ApiResponse(res, 200, null, 'Block removed');
});
