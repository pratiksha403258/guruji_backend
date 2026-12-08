import path from 'path';
import { ApiError } from '../utils/ApiError.js';
import { SAFE_FILE_NAME } from '../utils/safeName.js';
import { verifyKycSignature } from '../utils/signedUrl.js';
import { KYC_DIR } from '../services/storage.service.js';

/** GET /files/kyc/:name?exp=&sig= : only works with a fresh signature issued to an admin */
export const kycFile = (req, res, next) => {
  const { name } = req.params;
  if (!SAFE_FILE_NAME.test(name) || !verifyKycSignature(name, req.query.exp, req.query.sig))
    return next(ApiError.forbidden('Link expired or invalid'));

  res.sendFile(path.join(KYC_DIR, name), { headers: { 'Cache-Control': 'private, no-store' }, dotfiles: 'deny' }, (err) => {
    if (err) next(err.code === 'ENOENT' ? ApiError.notFound('File not found') : err);
  });
};
