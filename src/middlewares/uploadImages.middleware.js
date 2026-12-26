import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) =>
    /^image\/(jpeg|png|webp)$/.test(file.mimetype) ? cb(null, true) : cb(ApiError.badRequest('Only JPG, PNG or WEBP images')),
});

const wrap = (mw) => (req, res, next) =>
  mw(req, res, (err) => next(err?.name === 'MulterError' ? ApiError.badRequest(err.message) : err));

export const uploadSliderImage = wrap(parser.single('image'));
export const uploadReviewImages = wrap(parser.array('images', 5));
